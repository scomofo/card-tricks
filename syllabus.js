'use strict';

// Stable lesson numbers identify the material. Study order can change independently.
function createSyllabus(doc) {
  const ids = Array.from(doc.querySelectorAll('article.trick'), a => a.id)
    .sort((a,b) => a.slice(1) - b.slice(1));
  const intro = ids.indexOf('t221');
  if (intro >= 0 && ids.includes('t217')) {
    ids.splice(intro,1);
    ids.splice(ids.indexOf('t217'),0,'t221');
  }

  const paths = new Map();
  function addPath(id, title) {
    const links = doc.querySelectorAll('#' + id + ' ol a');
    const lessons = Array.from(links, link => link.hash.slice(1));
    paths.set(id, {id, title, ids:lessons});
    // Keep plain lesson links in the markup. The enhanced reader also remembers the path.
    links.forEach((link,i) => {
      link.dataset.lesson = lessons[i];
      link.hash = id + '/' + lessons[i];
    });
  }
  addPath('first-set','First five lessons');
  addPath('start-here-path','Beginner path');
  addPath('five-minute-set','Five-minute set');

  function locate(hash) {
    const parts = hash.split('/');
    const path = parts.length === 2 && paths.get(parts[0]);
    const requested = parts.at(-1);
    const id = ids.includes(requested) ? requested : 't1';
    const group = path && path.ids.includes(requested) ? path : null;
    const order = group ? group.ids : ids;
    const index = order.indexOf(id);
    const prefix = '#' + (group ? group.id + '/' : '');
    return {id, group, index, prefix, previous:order[index-1], next:order[index+1]};
  }

  // Challenge membership describes the method. Chapter subtitles mention unrelated tricks.
  const selfWorking = new Set([1,10,24,26,28,29,30,32,38,39,40,41,59,61,74,104,160,165,169,173,201,203]);
  const foundations = new Set([21,34,35,49,206,207,208,209,210,212,213,214,215]);
  function groups(article) {
    const tags = [];
    const n = Number(article.id.slice(1));
    if (selfWorking.has(n) || article.closest('#self-workers')) tags.push('self-worker');
    if (foundations.has(n)) tags.push('cardistry-foundations');
    if (paths.get('start-here-path').ids.includes(article.id)) tags.push('beginner-path');
    if (article.querySelector('.badge.easy') || tags.includes('beginner-path')) tags.push('beginner');
    return tags;
  }
  return {ids, paths, locate, groups};
}

if (typeof module !== 'undefined') module.exports = createSyllabus;
