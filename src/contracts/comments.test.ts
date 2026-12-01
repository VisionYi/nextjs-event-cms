import { describe,it,expect } from 'vitest';
import { commentBodySchema,createCommentSchema,likeCommentSchema } from './comments';

describe('comment input policy',()=>{
 it('trims edges and keeps line breaks and HTML as plain text',()=>{expect(commentBodySchema.parse('  <script>text</script>\n第二行  ')).toBe('<script>text</script>\n第二行');});
 it('uses UTF-16 length consistently with textarea maxlength',()=>{expect(commentBodySchema.safeParse('😀'.repeat(500)).success).toBe(true);expect(commentBodySchema.safeParse('😀'.repeat(501)).success).toBe(false);});
 it('rejects whitespace and forged authors',()=>{expect(commentBodySchema.safeParse(' \n ' ).success).toBe(false);expect(createCommentSchema.safeParse({eventId:'forest',body:'ok',requestId:crypto.randomUUID(),authorId:'forged'}).success).toBe(false);});
 it('requires a boolean desired like state',()=>{expect(likeCommentSchema.safeParse({eventId:'forest',commentId:'comment',liked:'true'}).success).toBe(false);});
});
