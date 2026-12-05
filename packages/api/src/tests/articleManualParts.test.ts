/**
 * Article parts about a guided manual are marked data-manual="<slug>" hidden:
 * the web reveals them, and Chupchu's get_article keeps them, only for viewers
 * who can see that manual.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/articleManualParts.test.ts
 */

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.ADMIN_EMAIL = 'admin@example.com';

import assert from 'assert';
import articles from '../../../shared/data/articles.json';

async function main() {
  const { withoutHiddenManualParts, visibleManuals } = await import('../services/content');
  const { findManual } = await import('../services/manuals');

  const marked = /<(\w+)\b[^>]*\bdata-manual="([^"]+)"[^>]*>[\s\S]*?<\/\1>/g;
  const found: string[] = [];
  for (const a of articles as Array<{ id: string; htmlContent?: string | null; htmlContentEn?: string | null }>) {
    for (const html of [a.htmlContent, a.htmlContentEn]) {
      if (!html) continue;
      for (const m of html.matchAll(marked)) {
        found.push(`${a.id}:${m[2]}`);
        assert.ok(findManual(m[2]), `${a.id}: unknown manual ${m[2]}`);
        assert.ok(/\shidden[\s>]/.test(m[0].slice(0, m[0].indexOf('>') + 1)), `${a.id}: marked parts start hidden`);
      }
      // outside the marked parts: no manual link and no mention of a guided manual
      const rest = withoutHiddenManualParts(html, () => false);
      assert.ok(!/href="\/manuals\//.test(rest), `${a.id}: unmarked manual link`);
      assert.ok(!/המדריך המודרך|למדריך המודרך|במדריך המודרך|guided (application )?manual/i.test(rest), `${a.id}: unmarked mention`);
      assert.ok(!/מדריך ה?מונחה/.test(html), `${a.id}: the term is "המדריך המודרך"`);
      assert.equal(withoutHiddenManualParts(html, () => true), html);
    }
  }
  assert.deepEqual(found.sort(), ['cpp:cpp-apply', 'cpp:cpp-apply', 'garlic-spray:garlic-spray', 'garlic-spray:garlic-spray']);

  // cpp-apply is a draft: only the admin's manuals list has it
  assert.ok(!visibleManuals(null).some(m => m.slug === 'cpp-apply'));
  assert.ok(visibleManuals('admin@example.com').some(m => m.slug === 'cpp-apply'));

  const cpp = (articles as Array<{ id: string; htmlContent?: string | null }>).find(a => a.id === 'cpp')!.htmlContent!;
  const hidden = withoutHiddenManualParts(cpp, () => false);
  assert.ok(hidden.includes('בירח יורד ועדיף ביום שורש.</div>'), 'the rest of the sentence stays');
  assert.ok(!hidden.includes('למינון המדויק'));
  assert.ok(cpp.includes('<span data-manual="cpp-apply" hidden> למינון המדויק היעזרו במחשבון שבמדריך המודרך ליישום.</span>'));

  console.log('articleManualParts (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });
