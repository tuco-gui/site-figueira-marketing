import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanArticle} from '../server/blog-engine/core.js';
import {figueiraBlog} from '../server/blog-engine/figueira-config.js';
const make = n => ({title:'SEO na prática',excerpt:'Guia de SEO',category:'SEO e Sites',content_markdown:'á'.repeat(n)});
test('accepts all 35,000 characters in institutional article', () => {
 const article = make(35000);
 assert.equal(cleanArticle(figueiraBlog, article).content_markdown, article.content_markdown);
});
test('rejects an oversized institutional article instead of truncating it', () => {
 assert.throws(() => cleanArticle(figueiraBlog, make(35001)), {status:422});
});
