const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 把文案里的 **重点** 渲染成加粗，其余内容原样转义输出 */
export const emphasize = (text: string) =>
  escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-foreground">$1</strong>');
