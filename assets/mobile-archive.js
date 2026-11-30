(() => {
      const archiveCards = document.querySelectorAll('#archive-main .app-grid li');
      const archivePageCount = document.querySelector('#archive-page-count');
      const archivePageAll = document.querySelector('#archive-page-all');
      const archivePageEmpty = document.querySelector('#archive-page-empty');
      const categories = document.querySelectorAll('#archive-main .app-section');
      const normalize = value => String(value).normalize('NFKC').toLowerCase();

      function filterArchivePage(query) {
        const terms = normalize(query || '').trim().split(/\s+/).filter(Boolean);
        let resultCount = 0;
        for (const card of archiveCards) {
          const copy = card.querySelector('.app-copy').textContent;
          const group = card.closest('.app-subcategory');
          const section = card.closest('.app-section');
          const searchable = normalize([copy, card.dataset.keywords, group.querySelector('h3').textContent, section.querySelector('h2').textContent, '归档'].join(' '));
          const matches = terms.every(term => searchable.includes(term));
          card.hidden = !matches;
          if (matches) resultCount += 1;
        }
        archivePageCount.textContent = resultCount + ' 项';
        archivePageAll.hidden = terms.length === 0;
        for (const group of document.querySelectorAll('#archive-main .app-subcategory')) {
          group.hidden = Array.from(group.querySelectorAll('li')).every(card => card.hidden);
        }
        for (const section of categories) {
          section.hidden = Array.from(section.querySelectorAll('.app-subcategory')).every(group => group.hidden);
        }
        archivePageEmpty.hidden = resultCount !== 0;
      }

      filterArchivePage(new URLSearchParams(location.search).get('q'));
    })();
