import asyncio
import logging
import os
import json
from urllib.parse import urlparse

from livekit import api
from synapse.api.constants import EventTypes
from synapse.http.server import DirectServeJsonResource, respond_with_json
from synapse.http.servlet import parse_string
from synapse.http.site import SynapseRequest
from synapse.module_api import ModuleApi

from ._constants import LIVEKIT_API_KEY_DEFAULT, LIVEKIT_API_SECRET_DEFAULT, LIVEKIT_URL, ROOM_ADMIN
from ._store import HubStore
from ._validation import get_user_power_level
from ._hub_client_api_config import HubClientApiConfig

logger = logging.getLogger(__name__)


def _is_localhost_url(url: str) -> bool:
    parsed = urlparse(url)
    host = parsed.hostname
    return host in {"localhost", "127.0.0.1", "::1"}


def _get_livekit_settings():
    livekit_url = os.getenv("LIVEKIT_URL", LIVEKIT_URL)

    livekit_api_key = os.getenv("LIVEKIT_API_KEY")
    livekit_api_secret = os.getenv("LIVEKIT_API_SECRET")

    if livekit_api_key and livekit_api_secret:
        return livekit_url, livekit_api_key, livekit_api_secret

    if _is_localhost_url(livekit_url):
        return livekit_url, LIVEKIT_API_KEY_DEFAULT, LIVEKIT_API_SECRET_DEFAULT

    raise RuntimeError(
        "LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set when LIVEKIT_URL is not localhost."
    )


def is_videocall_configured() -> bool:
    """True iff boot/start_hub.py found a usable LiveKit: an external one, or the bundled one it started."""
    return os.getenv("PUBHUBS_LIVEKIT_CONFIGURED") == "true"


def _is_videocall_admin_enabled(config: HubClientApiConfig) -> bool:
    """The hub admin's toggle in the hub settings; hubs whose settings predate the toggle count as off (same as the client)."""
    path = config.hub_description_path
    if not os.path.exists(path):
        path = config.default_hub_description_path
    try:
        with open(path, "r") as fd:
            return json.load(fd).get("videocall_admin_enabled") is True
    except (OSError, ValueError):
        logger.exception("Could not read hub settings for videocall_admin_enabled")
        return False


def is_videocall_available(config: HubClientApiConfig) -> bool:
    """LiveKit was found at boot and the hub admin has switched video calls on."""
    return is_videocall_configured() and _is_videocall_admin_enabled(config)


async def _create_room(room_name):
    livekit_url, livekit_api_key, livekit_api_secret = _get_livekit_settings()

    lkapi = api.LiveKitAPI(
        livekit_url,
        livekit_api_key,
        livekit_api_secret,
    )
    try:
        livekit_rooms = await lkapi.room.list_rooms(api.ListRoomsRequest())

        for room in livekit_rooms.rooms:
            if room.name == room_name:
                return room

        return await lkapi.room.create_room(api.CreateRoomRequest(name=room_name))
    finally:
        await lkapi.aclose()


async def _is_joined(module_api: ModuleApi, user_id: str, room_id: str) -> bool:
    room_state = await module_api.get_room_state(room_id, [(EventTypes.Member, user_id)])
    member_event = room_state.get((EventTypes.Member, user_id))
    return member_event is not None and member_event.membership == "join"


async def _call_is_active(room_name: str) -> bool:
    """Whether anyone is connected to the room's LiveKit call; a room that does not exist on livekit roomlist has no call."""
    livekit_url, livekit_api_key, livekit_api_secret = _get_livekit_settings()
    lkapi = api.LiveKitAPI(livekit_url, livekit_api_key, livekit_api_secret)
    try:
        # list_participants fails for a room that does not exist, so check that first.
        rooms = await lkapi.room.list_rooms(api.ListRoomsRequest(names=[room_name]))
        if not rooms.rooms:
            return False
        # Not num_participants from list_rooms: that count can be 0 while someone is connected.
        participants = await lkapi.room.list_participants(api.ListParticipantsRequest(room=room_name))
        return len(participants.participants) > 0
    finally:
        await lkapi.aclose()


async def _generate_access_token(pseudonym, username, room_name):
    livekit_url, livekit_api_key, livekit_api_secret = _get_livekit_settings()

    token = api.AccessToken(
        livekit_api_key,
        livekit_api_secret,
    ).with_grants(api.VideoGrants(room_join=True, room=room_name)).with_identity(pseudonym).with_name(username).to_jwt()

    return token, livekit_url


class VideoCallServlet(DirectServeJsonResource):
    """The secured rooms controller containing its basic CRUD functionality."""

    def __init__(
            self,
            config: HubClientApiConfig,
            store: HubStore,
            api: ModuleApi,
    ):
        super().__init__()
        self.config = config
        self.store = store
        self.module_api = api
        self.putChild(b"status", VideoCallStatusServlet(api))

    async def _may_use_video_call(self, user_id: str, room_id: str) -> bool:
        """Only secured rooms require the Yivi-disclosure allow-list check —
        same distinction as the user_may_join_room spam-checker hook in HubClientApi.py.

        Room admins (e.g. the room creator) are auto-joined at room creation and never
        go through Yivi disclosure, so they never get a row in allowed_to_join_room.
        Exempt them by power level instead of requiring a grant that can't exist for them.
        """
        if not await _is_joined(self.module_api, user_id, room_id):
            return False

        secured_room = await self.store.get_secured_room(room_id)
        if not secured_room:
            return True

        room_state = await self.module_api.get_room_state(room_id, [(EventTypes.PowerLevels, "")])
        power_levels_event = room_state.get((EventTypes.PowerLevels, ""))
        if power_levels_event and get_user_power_level(user_id, power_levels_event.content) >= ROOM_ADMIN:
            return True

        return await self.store.is_allowed(user_id, room_id)

    async def _async_render_GET(self, request: SynapseRequest):
        """Get an access token"""

        # Authenticate the user
        user = await self.module_api.get_user_by_req(request)

        if not is_videocall_available(self.config):
            respond_with_json(request, 403, {"error": "Video calls are not available on this hub"}, True)
            return

        pseudonym = user.authenticated_entity + ":" + user.device_id

        room_name = parse_string(request, "room_id")

        if not await self._may_use_video_call(user.authenticated_entity, room_name):
            respond_with_json(request, 403, {"error": "User is not allowed to join this room"}, True)
            return

        # Get the name that the user has requested
        token, livekit_url = await _generate_access_token(pseudonym=pseudonym, username=pseudonym, room_name=room_name)

        respond_with_json(request, 200, {"token": token, "livekit_url": livekit_url}, True)

    async def _async_render_POST(self, request: SynapseRequest):
        """Create a new video call room"""

        user = await self.module_api.get_user_by_req(request)

        if not is_videocall_available(self.config):
            respond_with_json(request, 403, {"error": "Video calls are not available on this hub"}, True)
            return

        room_name = parse_string(request, "room_id")

        if not await self._may_use_video_call(user.authenticated_entity, room_name):
            respond_with_json(request, 403, {"error": "User is not allowed to join this room"}, True)
            return

        try:
            # Synapse runs on Twisted, not asyncio; give the LiveKit API its own loop in a worker thread.
            await self.module_api.defer_to_thread(asyncio.run, _create_room(room_name=room_name))
            respond_with_json(request, 200, {}, True)
        except TypeError as e:
            logger.exception("Failed to create LiveKit room")
            respond_with_json(request, 400, {"errors": f"{str(e)}"}, True)


class VideoCallStatusServlet(DirectServeJsonResource):
    """GET /_synapse/client/videocall/status?room_id=<id>: whether anyone is connected to the room's call."""

    def __init__(self, module_api: ModuleApi):
        super().__init__()
        self.module_api = module_api

    async def _async_render_GET(self, request: SynapseRequest):
        user = await self.module_api.get_user_by_req(request)
        user_id = user.authenticated_entity
        room_id = parse_string(request, "room_id", required=True)

        # Only joined members may see whether a call is going on.
        if not await _is_joined(self.module_api, user_id, room_id):
            respond_with_json(request, 403, {"error": "User is not a member of this room"}, True)
            return

        # Synapse runs on Twisted, not asyncio; the LiveKit API needs a running asyncio loop, so give it its own in a worker thread.
        active = await self.module_api.defer_to_thread(asyncio.run, _call_is_active(room_id))
        respond_with_json(request, 200, {"active": active}, True)