import json
import traceback
import logging
from dataclasses import dataclass, asdict
from typing import TYPE_CHECKING

from synapse.api.errors import Codes, LoginError
from synapse.handlers.room import RoomCreationHandler, RoomShutdownHandler, ShutdownRoomParams
from synapse.http.server import DirectServeJsonResource, respond_with_json
from synapse.http.servlet import parse_json_object_from_request, parse_string
from synapse.http.site import SynapseRequest
from synapse.module_api import ModuleApi
from synapse.types import Requester

from ._hub_client_api_config import HubClientApiConfig
from ._validation import user_validator
from ._cors import set_allow_origin_header
from ._constants import HUB_ADMIN, USER
from ._secured_rooms_class import SecuredRoom
from ._store import HubStore

if TYPE_CHECKING:
    # Importing it at runtime outside a running Synapse hits a circular import in synapse.handlers.pagination.
    from synapse.handlers.pagination import PaginationHandler

logger = logging.getLogger(__name__)

class SecuredRoomsServlet(DirectServeJsonResource):
    """The secured rooms controller containing its basic CRUD functionality."""

    def __init__(
        self,
        config: HubClientApiConfig,
        store: HubStore,
        api: ModuleApi,
        room_creation_handler: RoomCreationHandler,
        room_shutdown_handler: RoomShutdownHandler,
        pagination_handler: "PaginationHandler",
    ):
        super().__init__()
        self._config = config
        self._store = store
        self._module_api = api
        self._room_creation_handler = room_creation_handler
        self._room_shutdown_handler = room_shutdown_handler
        self._pagination_handler = pagination_handler

    @user_validator(HUB_ADMIN)
    async def _async_render_GET(self, request: SynapseRequest, user_id: str):
        """List all secured rooms. Admin only."""
        set_allow_origin_header(request, self._config.allowed_origins)

        rooms = await self._store.get_secured_rooms()
        rooms = [room.to_dict() for room in rooms]
        respond_with_json(request, 200, rooms, True)

    @user_validator(HUB_ADMIN)
    async def _async_render_POST(self, request: SynapseRequest, user_id: str):
        """Create a new secured room"""
        set_allow_origin_header(request, self._config.allowed_origins)
            
        request_body = parse_json_object_from_request(request)
        new_room = SecuredRoom(**request_body)
        if new_room.room_id:
            respond_with_json(request, 400, {"errors": "'room_id' cannot be supplied when creating a room."}, True)
            return

        # Adds the room_id
        await new_room.matrix_create(
            self._module_api, self._room_creation_handler, user_id, self._config.server_notices_user
        )
        await self._store.create_secured_room(new_room)
        respond_with_json(request, 200, new_room.to_dict(), True)


    @user_validator(HUB_ADMIN)
    async def _async_render_PUT(self, request: SynapseRequest, user_id: str):
        """Update a secured room with the newly send options, will match on the room_id. Admin only."""
        set_allow_origin_header(request, self._config.allowed_origins)

        request_body = parse_json_object_from_request(request)
        updated_room = SecuredRoom(**request_body)

        current_room = await self._store.get_secured_room(updated_room.room_id)
        if current_room:
            if current_room.type.value != updated_room.type.value:
                respond_with_json(request, 400, {"errors": "Cannot update room type after creation"}, True)
                return

            await current_room.update_name(updated_room.name, self._module_api, user_id)
            await current_room.update_topic(updated_room.topic, self._module_api, user_id)
            await self._store.update_secured_room(updated_room)
            respond_with_json(request, 200, {"modified": updated_room.room_id}, True)
        else:
            respond_with_json(request, 400, {"errors": "No room with that id"}, True)


    # Will shut down and purge the room as well.
    @user_validator(HUB_ADMIN)
    async def _async_render_DELETE(self, request: SynapseRequest, user_id: str):
        """Delete a secured room"""

        set_allow_origin_header(request, self._config.allowed_origins)
    
    
        room_id = parse_string(request, "room_id")

        if not room_id:
            respond_with_json(request, 400, {"errors": "Please supply query parameter 'room_id'"}, True)
            return

        current_room = await self._store.get_secured_room(room_id)
        if not current_room:
            respond_with_json(request, 400, {"errors": f"No room with that id"}, True)
            return

        shutdown_params: ShutdownRoomParams = {
            "block": True,
            "purge": True,
            "force_purge": False,
            "requester_user_id": user_id,
            "new_room_user_id": None,
            "new_room_name": None,
            "message": None,
        }
        await self._room_shutdown_handler.shutdown_room(room_id, shutdown_params)
        await self._pagination_handler.purge_room(room_id, force=False)

        await self._store.delete_secured_room(current_room)
        respond_with_json(request, 200, {"deleted": room_id}, True)

class NoticesServlet(DirectServeJsonResource):
    def __init__(self, server_notices_user: str):
        super().__init__()
        self._server_notices_user = server_notices_user

    async def _async_render_GET(self, request: SynapseRequest):
        """Returns the Hub Notice"""
        notice = self._server_notices_user
        logger.info(f" Getting notice {notice}...")
        respond_with_json(request, 200, notice, True)


@dataclass
class SecuredRoomPublicMetadata:
    room_id: str
    name: str
    topic: str
    expiration_time_days: float
    user_txt: str
    type: str
    accepted: list[str]

    @classmethod
    def from_secured_room(cls, room: SecuredRoom) -> "SecuredRoomPublicMetadata":
        return cls(
            room_id=room.room_id,
            name=room.name,
            topic=room.topic,
            expiration_time_days=room.expiration_time_days,
            user_txt=room.user_txt,
            type=room.type,
            accepted=list(room.accepted.keys()),
        )


# Public metadata about a secured room. Requires an authenticated matrix user.
class SecuredRoomPublicMetadataServlet(DirectServeJsonResource):
    def __init__(self, store: str, module_api: ModuleApi):
        super().__init__()
        self._store = store
        self._module_api = module_api

    @user_validator(USER)
    async def _async_render_GET(self, request: SynapseRequest, user_id: str):
        """Return sanitised public information about a secured room.
        This endpoint is used by the join dialog to render the chips that
        tell the user which attributes they'll be asked to disclose.
        """

        if not request.args.get(b"room_id"):
            return respond_with_json(request, 400, {})

        room_id = b"".join(request.args.get(b"room_id")).decode()

        allowed_secured_room_info = await self._store.get_secured_room(room_id)

        if allowed_secured_room_info is None:
            respond_with_json(request, 404, {}, True)
            return
        
        public_metadata = SecuredRoomPublicMetadata.from_secured_room(allowed_secured_room_info)
        response_in_json = json.dumps(asdict(public_metadata))
        respond_with_json(request, 200, response_in_json, True)
