import { type PHEVENT } from '@hub-client/models/events/PHEvent';

/**
 * A node in the nested comment tree of a forum post.
 * Children are the comments that explicitly replied (m.in_reply_to) to this comment.
 */
interface ForumCommentNode {
	event: PHEVENT;
	children: ForumCommentNode[];
}

export { type ForumCommentNode };
