export const supplementaryHref = (topicId?: string, documentId?: string, page?: number) =>
  `/materials?collection=notes${topicId ? `&topic=${encodeURIComponent(topicId)}` : ''}${documentId ? `&document=${encodeURIComponent(documentId)}` : ''}${page ? `&page=${page}` : ''}`;

export const supplementaryVideoHref = (topicId: string, videoId: string) =>
  `${supplementaryHref(topicId)}&video=${encodeURIComponent(videoId)}`;

export const supplementaryNoteGroupHref = (topicId: string, groupId: string) =>
  `${supplementaryHref(topicId)}&group=${encodeURIComponent(groupId)}`;
