// Presentation only: existing application handlers still own every setting.
export function setupSettings() {
  const dialog = document.getElementById('settings');
  const controls = new Map([...dialog.querySelectorAll('[id]')].map(n => [n.id,n]));
  const take = id => { const el = controls.get(id); if (!el) throw new Error(`Missing settings control: ${id}`); return el; };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const shell = el('div', 'settings-shell');
  const header = el('header', 'settings-header');
  const heading = el('div'); heading.append(el('p', 'eyebrow', 'THE HOUSEHOLD PORTRAIT'));
  const title = el('h2', '', 'A few household arrangements'); title.id = 'settings-title'; heading.append(title);
  const version = el('span', 'version-badge'); version.id = 'settings-version';
  header.append(heading, version); shell.append(header);
  const nav = el('div', 'settings-tabs'); nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Settings sections'); shell.append(nav);
  const body = el('div', 'settings-body'); shell.append(body);
  const tabs = [], panels = [];
  let active = 0, returnFocus = null, dirty = false;
  function select(i, focus = false) {
    active = i;
    tabs.forEach((t,j) => { t.setAttribute('aria-selected', String(i===j)); t.tabIndex = i===j ? 0 : -1; panels[j].hidden = i!==j; });
    body.scrollTop = 0; if (focus) tabs[i].focus();
  }
  function panel(name, id, intro) {
    const i = panels.length, tab = el('button', '', name); tab.type='button'; tab.id=`tab-${id}`; tab.setAttribute('role','tab'); tab.setAttribute('aria-controls',`panel-${id}`);
    const p = el('section','settings-panel'); p.id=`panel-${id}`; p.setAttribute('role','tabpanel'); p.setAttribute('aria-labelledby',tab.id);
    p.append(el('p','section-intro',intro)); tab.onclick=()=>select(i);
    tab.onkeydown=e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;if(e.key==='Home')next=0;if(e.key==='End')next=tabs.length-1;if(next!==undefined){e.preventDefault();select(next,true);}};
    tabs.push(tab); panels.push(p); nav.append(tab); body.append(p); return p;
  }
  function card(p,title,description) {const c=el('section','settings-card');c.append(el('h3','',title));if(description)c.append(el('p','hint',description));p.append(c);return c;}
  function field(c,id,label,hint) {const n=take(id),wrap=el('div','setting-field'),l=el('label','',label);l.htmlFor=id;wrap.append(l,n);if(hint){const h=el('p','hint',hint);h.id=`${id}-hint`;n.setAttribute('aria-describedby',h.id);wrap.append(h);} c.append(wrap);return wrap;}
  function toggle(c,id,label,hint) {const n=take(id),l=el('label','setting-toggle');l.htmlFor=id;l.append(n,el('span','',label));c.append(l);if(hint)c.append(el('p','hint',hint));}
  function buttons(c,ids) {const row=el('div','settings-actions');ids.forEach(id=>row.append(take(id)));c.append(row);}
  const everyday=panel('Everyday','everyday','One does like things just so.');
  const usage=card(everyday,'Today');usage.append(take('usage'));
  const look=card(everyday,'Who is in the frame','Choose a portrait, then Save & return to switch.');field(look,'set-character','Portrait');field(look,'set-outfit','Outfit','Outfit changes are saved immediately.');
  const sound=card(everyday,'Voice & volume');toggle(sound,'set-smart','Sharper answers (bigger voice model, about 6 to 7 times the cost)');toggle(sound,'set-focus','Focus on the person in front (ignores background voices; turn off to be heard from across the room mid-conversation)');field(sound,'set-volume','Speaking volume',"In Fully Kiosk with its JavaScript interface enabled, this adjusts tablet call and media volume. Other browsers adjust playback volume only.").append(take('volume-val'));field(sound,'set-voice','Voice');buttons(sound,['set-hear']);
  const schedule=card(everyday,'Quiet hours & conversation');field(schedule,'set-min','Daily talk limit (minutes)');const times=el('div','settings-grid');schedule.append(times);field(times,'set-quiet-start','Quiet hours begin');field(times,'set-quiet-end','Quiet hours end');schedule.append(el('p','hint','During quiet hours, automatic greetings pause. A tap still wakes the portrait; names work when name listening is enabled.'));
  const quick=card(everyday,'A little adjustment');buttons(quick,['set-camcenter','set-demo']);quick.append(take('camcenter-msg'));take('set-demo').textContent='Silent demo';
  const personality=panel('Personality','personality','Names, manners, and firmly held opinions.');
  const manners=card(personality,'How to wake the portrait');field(manners,'set-name','Portrait name');field(manners,'set-wake','Wake-up behaviour');field(manners,'set-names','Names to listen for','Separate names with commas.');
  const persona=card(personality,'Character & manner');field(persona,'set-persona','Personality instructions','These shape how the portrait speaks and behaves.');
  const memories=panel('Memories','memories','The people and stories of this household.');
  card(memories,'People remembered').append(take('people'));card(memories,'Who {she} {has} become').append(take('sheet'));card(memories,'Recent diary').append(take('diary'));
  const care=card(memories,'Memory care');buttons(care,['set-export','set-restore','set-tidy']);const danger=el('details','settings-danger');danger.append(el('summary','','Erase household memories'));danger.append(el('p','hint','Removes saved faces and memories. Export a copy first if you want to keep them.'));buttons(danger,['set-wipe']);memories.append(danger);
  const muse=panel('Muse','muse','A little assistance from Squireel. Of all creatures.');
  const access=card(muse,'Muse upgrade','The portrait works without this optional connection.');toggle(access,'set-museon','Muse upgrade on');field(access,'set-musename','Muse’s name','What the portrait calls it out loud, for example Squireel.');field(access,'set-muse','People & Muse connections','Use the name the portrait knows, followed by = and the bridge name. Example: Hillary=hillary.');access.append(take('muse-status'));
  const voices=card(muse,'Recognition by voice','Optional fallback when a recognised face is not in view.');toggle(voices,'set-voiceunlock','Allow voice recognition for Muse');field(voices,'set-voicename','Name for this voice');buttons(voices,['set-voicerec','set-voiceforget']);voices.append(take('voice-status'));
  const setup=panel('Setup','setup','Camera adjustments, connection details, and troubleshooting.');
  const camera=card(setup,'Camera & gaze');field(camera,'set-camrot','Camera orientation');toggle(camera,'set-camflip','Swap left and right');buttons(camera,['set-camreset']);camera.append(take('rig-info'));buttons(camera,['set-mark','set-unmark']);
  const weather=card(setup,'Local weather');const coords=el('div','settings-grid');weather.append(coords);field(coords,'set-lat','Latitude');field(coords,'set-lon','Longitude');
  const connection=card(setup,'Connection');field(connection,'set-token','Device token');take('set-token').type='password';take('set-token').autocomplete='off';field(connection,'set-brain','Conversation service','Changing this takes effect after a page reload.');
  const diagnostics=card(setup,'Troubleshooting');toggle(diagnostics,'set-debug','Show conversation diagnostics');toggle(diagnostics,'set-debugcam','Show camera preview');const tech=el('p','hint');tech.id='settings-system';diagnostics.append(tech);buttons(diagnostics,['set-testlookup']);toggle(diagnostics,'set-transcripts','Keep transcripts for 30 days');{const th=take('transcripts-hint');th.className='hint';diagnostics.append(th);}const tl=take('testlookup-msg');tl.className='hint';diagnostics.append(tl);
  const reset=el('details','settings-danger');reset.append(el('summary','','Reset settings'));reset.append(el('p','hint','Returns device preferences to their defaults.'));buttons(reset,['set-reset']);setup.append(reset);
  const footer=el('footer','settings-footer'),status=el('span','save-hint','Outfits save immediately. Save other changes below.');status.setAttribute('role','status');const actions=el('div','settings-actions');const close=take('set-close'),save=take('set-save');close.textContent='Close';save.textContent='Save & return';save.classList.add('primary');const reload=take('set-reload');if(reload){reload.textContent='Reload app';reload.title='Get the newest version without restarting the tablet';actions.append(reload);}actions.append(close,save);footer.append(status,actions);shell.append(footer);
  dialog.replaceChildren(shell);dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','settings-title');
  take('set-min').min='1';take('set-min').max='1440';take('set-min').step='1';take('set-lat').min='-90';take('set-lat').max='90';take('set-lon').min='-180';take('set-lon').max='180';
  dialog.addEventListener('input',e=>{if(e.target.id==='set-outfit'||e.target.id==='set-voicename')return;dirty=true;status.textContent='Changes not saved';});
  dialog.addEventListener('change',e=>{if(e.target.id==='set-character'){status.textContent='Save to switch portraits. Other unsaved edits will not carry over.';dirty=true;}});
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close.click();}if(e.key==='Tab'){const items=[...dialog.querySelectorAll('button,input,select,textarea,summary,[tabindex="0"]')].filter(n=>!n.disabled&&n.getClientRects().length&&n.tabIndex>=0);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
  select(0);
  return {
    open(build,system){returnFocus=document.activeElement;version.textContent=`Version ${build}`;tech.textContent=system;dirty=false;status.textContent='Outfits save immediately. Save other changes below.';select(active);tabs[active].focus();},
    close(){if(dirty&&!confirm('Discard unsaved settings changes? Outfits and completed actions are already saved.'))return false;dirty=false;if(returnFocus?.isConnected)returnFocus.focus();return true;},
    saved(){dirty=false;status.textContent='Settings saved';},
    validate(){for(const id of ['set-min','set-lat','set-lon']){const n=take(id);if(!n.value.trim()||!n.checkValidity()){const i=panels.findIndex(p=>p.contains(n));select(i);n.focus();n.reportValidity();status.textContent='Check the highlighted value before saving.';return false;}}return true;}
  };
}
