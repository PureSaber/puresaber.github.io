const controls = document.querySelector('.controls');
    const search = document.querySelector('#app-search');
    const platformPicker = document.querySelector('.platform-picker');
    const platformSelect = document.querySelector('#app-platform');
    const categoryButtons = document.querySelectorAll('[data-filter]');
    const subcategoryControls = document.querySelector('#subcategory-controls');
    const subcategoryButtons = subcategoryControls.querySelector('.subcategory-filters');
    const status = document.querySelector('.result-count');
    const empty = document.querySelector('.empty');
    const archiveLink = document.querySelector('#archive-link');
    const archiveLabel = document.querySelector('#archive-link-label');
    const archiveCount = document.querySelector('#archive-link-count');
    const archiveHome = archiveLink.getAttribute('href');
    const normalize = value => String(value).normalize('NFKC').toLowerCase();
    const archiveKeywords = JSON.parse(archiveLink.dataset.archiveIndex).map(item => normalize([
      item.name, item.summary, item.keywords, item.category_title, item.subcategory_title,
      item.status, item.status_date_label, '归档'
    ].join(' ')));
    const availablePlatforms = {
      'ios-available': ['common', 'ios'],
      'android-available': ['common', 'android'],
    };
    const noMatch = Infinity;

    const directory = new Map(Array.from(document.querySelectorAll('[data-category]'), section => {
      const categoryTitle = section.querySelector('h2').textContent;
      const children = Array.from(section.querySelectorAll('[data-subcategory]'), child => {
        const title = child.querySelector('h3').textContent;
        const entries = Array.from(child.querySelectorAll('li'), element => {
          const copy = element.querySelector('.app-copy');
          const fields = [
            copy.querySelector('strong').textContent,
            copy.querySelector('span').textContent + ' ' + (element.dataset.keywords ?? ''),
            title,
            categoryTitle,
          ].map(field => normalize(field));
          return {element, fields};
        });
        return {child, title, entries};
      });
      return [section.dataset.category, {section, children}];
    }));
    let category = 'all';
    let subcategory = 'all';

    function matchRank(terms, fields) {
      let rank = 0;
      for (const term of terms) {
        const field = fields.findIndex(value => value.includes(term));
        if (field === -1) return noMatch;
        rank = Math.max(rank, field);
      }
      return rank;
    }

    function orderResults(results) {
      results.sort((a, b) => a.rank - b.rank);
      for (let i = results.length - 2; i >= 0; i -= 1) {
        const element = results[i].element;
        const next = results[i + 1].element;
        if (element.nextElementSibling !== next) next.before(element);
      }
    }

    function updateDirectory() {
      const platform = platformSelect.value;
      const platforms = availablePlatforms[platform] ?? [platform];
      const terms = normalize(search.value).trim().split(/\s+/).filter(Boolean);
      const sectionResults = [];
      let total = 0;

      for (const [key, {section, children}] of directory) {
        const inCategory = category === 'all' || category === key;
        const childResults = [];
        let sectionCount = 0;
        for (const {child, entries} of children) {
          const inSubcategory = subcategory === 'all' || subcategory === child.dataset.subcategory;
          const entryResults = [];
          let childCount = 0;
          let childRank = noMatch;
          for (const {element, fields} of entries) {
            const inPlatform = platform === 'all' || platforms.includes(element.dataset.platform);
            const rank = inCategory && inSubcategory && inPlatform ? matchRank(terms, fields) : noMatch;
            element.hidden = rank === noMatch;
            if (!element.hidden) childCount += 1;
            childRank = Math.min(childRank, rank);
            entryResults.push({element, rank: terms.length ? rank : 0});
          }
          orderResults(entryResults);
          child.hidden = childCount === 0;
          sectionCount += childCount;
          childResults.push({element: child, rank: terms.length ? childRank : 0});
        }
        orderResults(childResults);
        section.hidden = sectionCount === 0;
        const sectionRank = Math.min(...childResults.map(result => result.rank));
        sectionResults.push({element: section, rank: sectionRank});
        total += sectionCount;
      }
      orderResults(sectionResults);

      const archivedCount = terms.length
        ? archiveKeywords.filter(keywords => terms.every(term => keywords.includes(term))).length
        : 0;
      archiveLabel.textContent = archivedCount ? '查看归档结果' : '应用归档';
      archiveCount.textContent = (archivedCount || archiveKeywords.length) + ' 项';
      archiveLink.href = archivedCount
        ? archiveHome + '?' + new URLSearchParams({q: terms.join(' ')})
        : archiveHome;
      status.textContent = total + ' 个应用' + (archivedCount ? ' · ' + archivedCount + ' 项归档' : '');
      const noResults = total === 0 && archivedCount === 0;
      empty.hidden = !noResults;
    }

    function selectPressed(buttons, selection) {
      for (const button of buttons) button.setAttribute('aria-pressed', String(button === selection));
    }

    function renderSubcategories() {
      subcategoryButtons.replaceChildren();
      subcategoryControls.hidden = category === 'all';
      if (category === 'all') return;

      const options = [['all', '全部子类'], ...directory.get(category).children.map(({child, title}) =>
        [child.dataset.subcategory, title])];
      for (const [key, title] of options) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = title;
        button.setAttribute('aria-pressed', String(key === subcategory));
        button.addEventListener('click', () => {
          subcategory = key;
          selectPressed(subcategoryButtons.children, button);
          updateDirectory();
        });
        subcategoryButtons.append(button);
      }
    }

    for (const button of categoryButtons) {
      button.addEventListener('click', () => {
        category = button.dataset.filter;
        subcategory = 'all';
        selectPressed(categoryButtons, button);
        renderSubcategories();
        updateDirectory();
      });
    }

    search.addEventListener('input', updateDirectory);
    platformSelect.addEventListener('change', updateDirectory);

    for (const icon of document.querySelectorAll('.app-icon img')) {
      const useInitial = () => { icon.hidden = true; };
      icon.addEventListener('error', useInitial);
      if (icon.complete && icon.naturalWidth === 0) useInitial();
    }

    function revealLinkedApp() {
      const target = document.getElementById(location.hash.slice(1));
      if (!target?.matches('.app-grid li')) return;
      if (target.closest('[hidden]')) {
        search.value = '';
        platformSelect.value = 'all';
        category = 'all';
        subcategory = 'all';
        selectPressed(categoryButtons, categoryButtons[0]);
        renderSubcategories();
        updateDirectory();
      }
      target.scrollIntoView();
    }

    window.addEventListener('hashchange', revealLinkedApp);
    platformPicker.hidden = false;
    controls.hidden = false;
    updateDirectory();
    revealLinkedApp();
