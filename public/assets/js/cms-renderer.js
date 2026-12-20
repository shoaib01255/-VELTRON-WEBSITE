(() => {
  'use strict';

  const PUBLIC_ORIGIN = 'https://official-veltron.pages.dev/';

  function element(tag, className, text) {
    const node=document.createElement(tag);
    if(className) node.className=className;
    if(text!==undefined && text!==null) node.textContent=String(text);
    return node;
  }

  function safeHref(value, fallback='#') {
    const input=String(value||'').trim();
    if(!input || input.startsWith('//')) return fallback;
    const protocol=input.match(/^([a-z][a-z0-9+.-]*):/i);
    if(protocol && !['https','http','mailto','tel'].includes(protocol[1].toLowerCase())) return fallback;
    return input;
  }

  function safeImage(value, fallback='assets/images/veltron-logo-4k.png') {
    const input=String(value||'').trim();
    if(!input || input.startsWith('//')) return fallback;
    const protocol=input.match(/^([a-z][a-z0-9+.-]*):/i);
    if(protocol && !['https','http'].includes(protocol[1].toLowerCase())) return fallback;
    return input;
  }

  function safeCssColor(value) {
    const input=String(value||'').trim();
    return /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(input)
      ? input
      : '';
  }

  function applySectionStyle(section, props) {
    const top=Math.max(0,Math.min(300,Number(props.paddingTop)||0));
    const bottom=Math.max(0,Math.min(300,Number(props.paddingBottom)||0));
    section.style.paddingTop=top+'px';
    section.style.paddingBottom=bottom+'px';

    const background=safeCssColor(props.backgroundColor);
    const text=safeCssColor(props.textColor);
    const alignment=['left','center','right'].includes(props.alignment)?props.alignment:'';

    if(background) section.style.backgroundColor=background;
    if(text) section.style.color=text;
    if(alignment) section.style.textAlign=alignment;
  }

  function applySectionElementStyles(section, props) {
    const container=section.querySelector('.container');
    const contentWidth=Number(props.contentWidth);
    if(container && Number.isFinite(contentWidth) && contentWidth>=320 && contentWidth<=1600) {
      container.style.maxWidth=contentWidth+'px';
    }

    const headingSize=Number(props.headingSize);
    if(Number.isFinite(headingSize) && headingSize>=20 && headingSize<=100) {
      section.querySelectorAll('h1,h2,h3').forEach(node=>{
        node.style.fontSize=headingSize+'px';
      });
    }

    const bodySize=Number(props.bodySize);
    if(Number.isFinite(bodySize) && bodySize>=10 && bodySize<=30) {
      section.querySelectorAll('p,li').forEach(node=>{
        node.style.fontSize=bodySize+'px';
      });
    }

    if(props.cardRadius!==undefined && props.cardRadius!=='') {
      const radius=Number(props.cardRadius);
      if(Number.isFinite(radius) && radius>=0 && radius<=48) {
        section.querySelectorAll('.info-card,.visual-card').forEach(node=>{
          node.style.borderRadius=radius+'px';
        });
      }
    }

    if(props.gridGap!==undefined && props.gridGap!=='') {
      const gap=Number(props.gridGap);
      if(Number.isFinite(gap) && gap>=0 && gap<=60) {
        section.querySelectorAll('.grid-2,.grid-3,.hero-grid').forEach(node=>{
          node.style.gap=gap+'px';
        });
      }
    }
  }

  function renderHero(props) {
    const section=element('section','hero');
    applySectionStyle(section,props);
    const container=element('div','container hero-grid');
    const copy=element('div');
    copy.append(element('span','eyebrow',props.eyebrow));

    const heading=element('h1');
    heading.append(document.createTextNode(String(props.headingBefore||'' )+' '));
    heading.append(element('span','gradient-text',props.highlight));
    heading.append(document.createTextNode(' '+String(props.headingAfter||'')));
    copy.append(heading,element('p','lead',props.description));

    const actions=element('div','hero-actions');
    const primary=element('a','btn primary',props.primaryText);
    primary.href=safeHref(props.primaryUrl,'about.html');
    const secondary=element('a','btn ghost',props.secondaryText);
    secondary.href=safeHref(props.secondaryUrl,'tokenomics.html');
    actions.append(primary,secondary);
    copy.append(actions);

    const card=element('div','visual-card hero-logo-card');
    const wrap=element('div','hero-logo-wrap');
    const logo=element('img','hero-logo');
    logo.src=safeImage(props.logoUrl);
    logo.alt='VELTRON official logo';
    wrap.append(logo);
    card.append(wrap,element('div','hero-logo-caption','VELTRON · VLN'));

    container.append(copy,card);
    section.append(container);
    return section;
  }

  function renderOverview(props) {
    const section=element('section','section'+(props.variant==='alt'?' alt':''));
    applySectionStyle(section,props);
    const container=element('div','container');
    const head=element('div','section-head');
    const titleBlock=element('div');
    titleBlock.append(element('span','eyebrow',props.eyebrow));
    const heading=element('h2');
    heading.append(document.createTextNode(String(props.headingFirst||'')));
    heading.append(document.createElement('br'));
    heading.append(document.createTextNode(String(props.headingSecond||'')));
    titleBlock.append(heading);
    head.append(titleBlock,element('p','',props.description));

    const grid=element('div','grid-3');
    const cards=(Array.isArray(props.cards)?props.cards:[])
      .filter(cardData=>cardData && typeof cardData==='object' && !Array.isArray(cardData));
    cards.slice(0,24).forEach(cardData=>{
      const card=element('a','info-card');
      card.href=safeHref(cardData.url);
      card.append(element('div','icon-box',cardData.icon||'✦'));
      card.append(element('h3','',cardData.title));
      card.append(element('p','',cardData.description));
      grid.append(card);
    });

    container.append(head,grid);
    section.append(container);
    return section;
  }

  function renderNews(props) {
    const section=element('section','section'+(props.variant==='alt'?' alt':''));
    applySectionStyle(section,props);
    const container=element('div','container');
    const head=element('div','section-head');
    const titleBlock=element('div');
    titleBlock.append(element('span','eyebrow',props.eyebrow));
    titleBlock.append(element('h2','',props.title));
    const allNews=element('a','btn ghost',props.buttonText);
    allNews.href=safeHref(props.buttonUrl,'news.html');
    head.append(titleBlock,allNews);

    const feed=element('div','news-grid');
    feed.id='home-news-feed';
    feed.dataset.newsLimit=String(Math.max(1,Math.min(12,Number(props.maximumItems)||3)));
    feed.append(element('p','news-empty','Loading latest updates…'));

    container.append(head,feed);
    section.append(container);
    return section;
  }

  function renderFeatureSplit(props) {
    const section=element('section','section'+(props.variant==='alt'?' alt':''));
    applySectionStyle(section,props);
    const container=element('div','container grid-2');
    const main=element('div');
    main.append(element('span','eyebrow',props.eyebrow));
    main.append(element('h2','',props.title));
    main.append(element('p','lead',props.description));
    const button=element('a','btn primary',props.buttonText);
    button.href=safeHref(props.buttonUrl,'utility.html');
    main.append(button);

    const aside=element('div','info-card');
    aside.append(element('h3','',props.sideTitle));
    aside.append(element('p','',props.sideDescription));
    const tags=element('div');
    tags.style.marginTop='20px';
    (Array.isArray(props.tags)?props.tags:[]).slice(0,12).forEach(tag=>{
      tags.append(element('span','pill',tag),document.createTextNode(' '));
    });
    aside.append(tags);

    container.append(main,aside);
    section.append(container);
    return section;
  }

  function renderTextSection(props) {
    const section=element('section','section'+(props.variant==='alt'?' alt':''));
    applySectionStyle(section,props);
    const container=element('div','container');
    container.append(element('span','eyebrow',props.eyebrow));
    container.append(element('h2','',props.title));
    container.append(element('p','lead',props.description));
    section.append(container);
    return section;
  }

  function renderCta(props) {
    const section=element('section','section'+(props.variant==='alt'?' alt':''));
    applySectionStyle(section,props);
    const container=element('div','container');
    const card=element('div','info-card');
    card.append(element('span','eyebrow',props.eyebrow));
    card.append(element('h2','',props.title));
    card.append(element('p','',props.description));
    const button=element('a','btn primary',props.buttonText);
    button.href=safeHref(props.buttonUrl);
    card.append(button);
    container.append(card);
    section.append(container);
    return section;
  }

  const renderers={
    hero:renderHero,
    overview:renderOverview,
    news_feed:renderNews,
    feature_split:renderFeatureSplit,
    text_section:renderTextSection,
    cta:renderCta
  };

  function render(page, content) {
    if(page!=='home' || !content || content.schemaVersion!==1 || !Array.isArray(content.sections)) {
      return false;
    }

    const main=document.querySelector('main');
    if(!main) return false;

    const fragment=document.createDocumentFragment();

    content.sections.slice(0,80).forEach(sectionData=>{
      if(!sectionData || sectionData.visible===false || !renderers[sectionData.type]) return;
      const props=sectionData.props && typeof sectionData.props==='object'
        ? sectionData.props
        : {};
      const rendered=renderers[sectionData.type](props);
      applySectionElementStyles(rendered,props);
      fragment.append(rendered);
    });

    main.replaceChildren(fragment);
    document.dispatchEvent(new CustomEvent('veltron:cms-rendered',{detail:{page}}));
    return true;
  }

  window.VELTRON_CMS_RENDERER={render};
})();
