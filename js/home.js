import * as D from './data.js?v=22';
import { icon } from './icons.js?v=22';

export function homeDashboard(state, ui, { esc, coverBox, logoMark }) {
  const runs=state.runs.filter(r=>!r.archived);
  const pulls=state.pullItems.filter(p=>!p.archived);
  const shelf=[...D.physicalRuns(state,false).map(run=>({run,title:run.title,cover:run.cover})),
    ...state.physicalTbr.items.map(item=>({item,title:item.title,cover:item.cover}))];
  const tbrCount=shelf.length+(state.physicalTbr.legacyCount||0);
  const progressText=r=>{
    const p=D.runProgress(r);
    return p.total ? p.done+' of '+p.total+' issues' : p.label;
  };
  const meter=r=>{
    const p=D.runProgress(r);
    return '<div class="home-meter"><span class="home-meter-track" role="progressbar" aria-label="Reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p.percent+'"><i style="width:'+p.percent+'%"></i></span><strong>'+p.percent+'<em>%</em></strong></div>';
  };
  const sectionHead=(title,href,label,mark='dot')=>'<div class="home-section-head"><h2><i class="home-mark '+mark+'"></i>'+title+'</h2><a href="#'+href+'">'+label+' '+icon('chevronRight')+'</a></div>';
  const finished=[];
  for(const run of runs) {
    for(const issue of D.countedIssues(run)) if(issue.done) finished.push({run,issue,stamp:Date.parse(issue.doneAt)||0});
    if(run.lane==='finished' && !D.countedIssues(run).some(i=>i.done)) finished.push({run,issue:null,stamp:0});
  }
  finished.sort((a,b)=>b.stamp-a.stamp);
  const latest=finished[0];
  let next=D.nextMainRun(state);
  if(!next) next=['now','next','side'].flatMap(lane=>runs.filter(r=>r.lane===lane && D.getNextIssue(r)))[0]||null;
  const issue=next && D.getNextIssue(next);
  const fallback=!issue ? (shelf[0] ? {title:shelf[0].title,cover:shelf[0].cover,route:'shelf'} : pulls[0] ? {title:pulls[0].title,cover:pulls[0].cover,route:'pull'} : null) : null;
  const active=runs.filter(r=>['now','next','side'].includes(r.lane) && D.runProgress(r).percent>0 && D.runProgress(r).percent<100);
  const now=new Date(), end=new Date(now);end.setDate(end.getDate()+7);
  const dated=pulls.some(p=>p.releaseDate);
  const thisWeek=pulls.filter(p=>{const d=D.parseDateOnly(p.releaseDate);return d && d>=D.parseDateOnly(now) && d<=end;}).length;
  const preorder=pulls.filter(p=>p.status==='preordered').length;
  const rail=(items,kind)=>'<div class="home-rail">'+items.map(item=>{
    const r=kind==='run'?item:item.run;
    const title=kind==='run'?item.title:item.title, cover=kind==='run'?item.cover:item.cover;
    const attrs=r?'data-action="open-run" data-run="'+esc(r.id)+'"':'href="#shelf"';
    const tag=r?'button':'a';
    return '<'+tag+' class="home-rail-item" '+(r?'type="button" ':'')+attrs+'>'+coverBox(cover,title,'home-rail-cover')+'<span>'+esc(title)+'</span></'+tag+'>';
  }).join('')+'</div>';
  const stats='<div class="home-stats">'+[['runs',runs.length,'Library'],['pull',pulls.length,'Pull'],['shelf',tbrCount,'In TBR']].map(([route,count,label])=>'<a href="#'+route+'"><strong>'+count+'</strong><span>'+label+'</span></a>').join('')+'</div>';
  const empty=!runs.length && !pulls.length && !tbrCount;
  let body='';
  if(empty) {
    body='<div class="home-empty home-onboarding">'+logoMark('home-empty-logo')
      +'<p class="home-kicker">Reading order first · reader for files you own</p>'
      +'<h1 id="home-title">Know what to read next.</h1>'
      +'<p class="home-lead">Track what you own, follow reading orders, and get what to read next.</p>'
      +'<ol class="home-steps">'
      +'<li><strong>Add what you own</strong><span>Scan a UPC or cover, or add by name.</span></li>'
      +'<li><strong>Put it in order</strong><span>Now Reading, Up Next, Side Lane — your order, your pace.</span></li>'
      +'<li><strong>Check off, get next</strong><span>Finish an issue and Issue One surfaces what\'s next.</span></li>'
      +'</ol>'
      +'<p class="home-note"><strong>Now with a reader for files you own.</strong> Upload DRM-free CBZ, PDF or EPUB and read here with your page saved on this device — or jump to Marvel, DC, Libby or Kindle from any book. Catalog lookups just help fill in details; your reading order is the core.</p>'
      +'<div class="home-empty-actions"><button class="home-primary" data-action="open-quick">'+icon('plus')+' Add your first comic</button><button class="home-outline" data-action="open-auto-import">'+icon('scan')+' Scan UPC or cover</button><a class="home-outline" href="#reader">Open reader</a></div>'
      +'<p class="home-blank-note">Blank tester — starts at 0 / 0 / 0. Your data stays on this device.</p>'
      +'</div>'+stats;
  } else {
    if(latest) {
      const label=latest.issue?D.issueLabel(latest.issue):'Finished';
      const when=latest.stamp?D.formatRelativeDay(new Date(latest.stamp)):'Date unavailable';
      body+=sectionHead('Latest read','runs','View history')+
        '<button type="button" class="home-latest home-card" data-action="open-run" data-run="'+esc(latest.run.id)+'">'+coverBox(latest.run.cover,latest.run.title,'home-latest-cover')+
        '<span class="home-card-info"><strong>'+esc(latest.run.title+' '+label)+'</strong><small>Finished · '+esc(when)+' · '+esc(progressText(latest.run))+'</small>'+meter(latest.run)+'</span>'+icon('chevronRight')+'</button>';
    }
    body+='<div class="home-next-head"><h1 id="home-title">Next issue<i></i></h1><a href="#runs">See all '+icon('chevronRight')+'</a></div>';
    if(issue) {
      body+='<article class="home-next home-card"><div class="home-cover-stage" data-hero-stage data-run-id="'+esc(next.id)+'" data-issue-id="'+esc(issue.id)+'" tabindex="0" aria-label="Next issue. Swipe or double-click to mark read."><div data-hero-card>'+coverBox(next.cover,next.title,'home-next-cover')+'</div></div>'+
        '<div class="home-card-info"><span class="home-kicker">Continue</span><h2>'+esc(next.title+' '+D.issueLabel(issue))+'</h2>'+
        (next.creator?'<p>'+esc(next.creator)+'</p>':'')+'<small>'+esc(progressText(next))+'</small>'+meter(next)+
        '<div class="home-next-actions"><button class="home-primary" data-action="home-continue" data-run="'+esc(next.id)+'" data-issue="'+esc(issue.id)+'">Continue '+icon('arrowRight')+'</button>'+
        '<button class="home-outline" data-action="done-hero" data-run="'+esc(next.id)+'" data-issue="'+esc(issue.id)+'">Mark read</button></div></div></article>';
    } else if(fallback) {
      body+='<a class="home-next home-card" href="#'+fallback.route+'">'+coverBox(fallback.cover,fallback.title,'home-next-cover')+'<div class="home-card-info"><span class="home-kicker">Up next</span><h2>'+esc(fallback.title)+'</h2><small>Open '+(fallback.route==='shelf'?'TBR':'Pull')+'</small></div></a>';
    } else body+='<p class="home-muted">No next issue tracked yet.</p>';
    const rec=D.nextReads(state,8);
    if(rec.source && rec.items.length) {
      body+=sectionHead('Read next','runs','Library')+
        '<p class="home-rec-source">Finished <strong>'+esc(rec.source.title)+'</strong>'+(rec.pathLabel?' · '+esc(rec.pathLabel):'')+'</p>'+
        '<div class="rec-list home-rec-list">'+rec.items.map(item=>{
          const marker=item.kind==='path'?String(item.step):item.kind==='library'?'✓':'★';
          const kind=item.kind==='path'?(item.step===1?'Direct follow-up':'Step '+item.step+' on the path'):item.kind==='library'?'Already in your library':'More in this universe';
          const actions=item.inLibrary
            ? '<button type="button" class="home-primary rec-btn" data-action="open-run" data-run="'+esc(item.inLibrary)+'">Open in Library</button>'
            : '<button type="button" class="home-primary rec-btn" data-action="rec-add" data-rec-mode="run" data-rec-title="'+esc(item.title)+'" data-rec-creator="'+esc(item.creator)+'" data-rec-category="'+esc(item.category)+'" data-rec-note="'+esc('Read next after '+rec.source.title+' — '+item.why)+'">+ Library</button>'+
              '<button type="button" class="home-outline rec-btn" data-action="rec-add" data-rec-mode="pull" data-rec-title="'+esc(item.title)+'" data-rec-note="'+esc('Read next after '+rec.source.title)+'">Pull</button>'+
              '<button type="button" class="home-outline rec-btn" data-action="rec-add" data-rec-mode="shelf" data-rec-title="'+esc(item.title)+'" data-rec-note="'+esc('Read next after '+rec.source.title)+'">TBR</button>';
          return '<article class="rec-card"><span class="rec-marker" aria-hidden="true">'+esc(marker)+'</span><div class="rec-main">'+
            '<p class="rec-kind"><i class="rec-dot" aria-hidden="true"></i>'+esc(kind)+(item.detail?' · '+esc(item.detail):'')+'</p>'+
            '<h3 class="rec-title">'+esc(item.title)+'</h3>'+(item.creator?'<p class="rec-creator">'+esc(item.creator)+'</p>':'')+
            '<p class="rec-why">'+esc(item.why)+'</p>'+
            '<div class="rec-actions">'+actions+'</div></div></article>';
        }).join('')+'</div>';
    }
    if(shelf.length) body+=sectionHead('TBR shelf','shelf','View all ('+tbrCount+')')+rail(shelf,'shelf');
    body+=stats;
    if(active.length) body+=sectionHead('Continue reading','runs','View all','dash')+rail(active,'run');
    body+='<div class="home-pull-strip"><a href="#pull"><span>Pull</span><strong>'+pulls.length+' '+(pulls.length===1?'issue':'issues')+'</strong><small>Active pull list</small></a><a href="#pull"><span>'+(dated?'This week':'Preordered')+'</span><strong>'+(dated?thisWeek+' new':preorder+' preordered')+'</strong><small>'+(dated?'Releasing in the next 7 days':'On your pull list')+'</small></a></div>';
  }
  return '<section class="view home-dashboard" aria-labelledby="home-title"><p class="home-day">'+esc(ui.todayLabel || '')+'</p>'+body+'</section>';
}
