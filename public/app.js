const state = { places: [], filter: 'All', search: '', sortTop: true, selected: null };
const icons = { Food: '☕', Study: '▤', Hangout: '✿', Services: '✚', Safety: '♡', Other: '⌖' };
const list = document.getElementById('placeList');
const markers = document.getElementById('markers');
const toast = document.getElementById('toast');
const dialog = document.getElementById('suggestDialog');
const reviewDialog = document.getElementById('reviewDialog');
const rideDialog = document.getElementById('rideDialog');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const average = p => p.rating || (p.reviews?.length ? p.reviews.reduce((n,r)=>n+r.rating,0)/p.reviews.length : 0);

async function loadPlaces() {
  const response = await fetch('/api/places');
  state.places = await response.json();
  render();
}
function visiblePlaces() {
  return state.places.filter(p => (state.filter === 'All' || p.category === state.filter) && `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(state.search.toLowerCase())).sort((a,b) => state.sortTop ? average(b)-average(a) : a.name.localeCompare(b.name));
}
function render() {
  const places = visiblePlaces();
  document.getElementById('spotCount').textContent = state.places.length;
  document.getElementById('mapResultCount').textContent = `${places.length} spots`;
  document.getElementById('approvedCount').textContent = state.places.length;
  document.getElementById('reviewCount').textContent = state.places.reduce((n,p)=>n+(p.reviews?.length||0),0);
  list.innerHTML = places.length ? places.slice(0,7).map(p => `<article class="place-card ${state.selected===p.id?'selected':''}" data-id="${esc(p.id)}"><div class="place-icon ${esc(p.category.toLowerCase())}">${icons[p.category] || icons.Other}</div><div><div class="place-name">${esc(p.name)}</div><div class="place-meta">${esc(p.category)} · ${p.reviews.length} ${p.reviews.length===1?'review':'reviews'}</div>${state.selected===p.id?`<button class="primary-button" data-ride="${esc(p.id)}" type="button">Book a ride</button>`:''}</div><div class="rating"><span>★</span> ${average(p).toFixed(1)}</div><button class="review-button" data-review="${esc(p.id)}">Review</button></article>`).join('') : '<div class="empty-state"><b>No spots found yet</b>Try another filter or add the first one.</div>';
  markers.innerHTML = places.map((p,i) => {
    // Demo coordinates are projected into the illustrated campus map bounds.
    const left = Math.max(8, Math.min(92, 49 + (p.lng - 77.594) * 2600));
    const top = Math.max(14, Math.min(89, 49 - (p.lat - 12.972) * 1700));
    return `<button class="marker ${p.status==='pending'?'pending':''} ${state.selected===p.id?'selected':''}" data-marker="${esc(p.id)}" style="left:${left}%;top:${top}%" title="${esc(p.name)}"><span class="marker-pin"><span>${icons[p.category] || icons.Other}</span></span></button>`;
  }).join('');
  list.querySelectorAll('.place-card').forEach(card => card.addEventListener('click', e => { if (!e.target.closest('.review-button, [data-ride]')) selectPlace(card.dataset.id); }));
  list.querySelectorAll('[data-review]').forEach(button => button.addEventListener('click', e => { e.stopPropagation(); openReview(button.dataset.review); }));
  list.querySelectorAll('[data-ride]').forEach(button => button.addEventListener('click', e => { e.stopPropagation(); openRide(button.dataset.ride); }));
  markers.querySelectorAll('[data-marker]').forEach(marker => marker.addEventListener('click', () => selectPlace(marker.dataset.marker)));
}
function selectPlace(id) {
  state.selected = id; render();
  const card = list.querySelector(`[data-id="${CSS.escape(id)}"]`); if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function showToast(message) { toast.textContent = message; toast.classList.add('show'); setTimeout(()=>toast.classList.remove('show'),2600); }
function openSuggestion() { document.getElementById('formMessage').textContent=''; dialog.showModal(); }
function openReview(id) {
  const place = state.places.find(p=>p.id===id); if (!place) return;
  document.getElementById('reviewPlaceName').textContent = `Your tip about ${place.name} helps the next student.`;
  document.querySelector('#reviewForm [name="placeId"]').value = id;
  document.getElementById('reviewMessage').textContent=''; reviewDialog.showModal();
}
function localDateTimeValue(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function openRide(id) {
  const place = state.places.find(p => p.id === id); if (!place) return;
  state.selected = id;
  render();
  const form = document.getElementById('rideForm');
  form.reset();
  form.querySelector('[name="placeId"]').value = id;
  document.getElementById('rideDestination').value = place.name;
  document.getElementById('rideMessage').textContent = '';
  const now = new Date();
  const departure = new Date(now.getTime() + 30 * 60000);
  departure.setMinutes(Math.ceil(departure.getMinutes() / 5) * 5, 0, 0);
  const pickupTime = form.querySelector('[name="pickupTime"]');
  pickupTime.min = localDateTimeValue(now);
  pickupTime.value = localDateTimeValue(departure);
  rideDialog.showModal();
}
document.getElementById('filters').addEventListener('click', e => {
  const button=e.target.closest('[data-filter]'); if(!button)return;
  state.filter=button.dataset.filter; document.querySelectorAll('.filter').forEach(el=>el.classList.toggle('active',el===button)); render();
});
document.getElementById('search').addEventListener('input', e=>{state.search=e.target.value;render();});
document.getElementById('sortButton').addEventListener('click', e=>{state.sortTop=!state.sortTop;e.currentTarget.textContent=state.sortTop?'↕  Top rated':'↕  A to Z';render();});
document.getElementById('viewAll').addEventListener('click',()=>{state.sortTop=false;document.getElementById('sortButton').textContent='↕  A to Z';render();});
document.getElementById('suggestOpen').addEventListener('click',openSuggestion);
document.getElementById('suggestBottom').addEventListener('click',openSuggestion);
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
document.getElementById('nearMe').addEventListener('click',()=>{
  if(!navigator.geolocation){showToast('Location is not available in this browser.');return;}
  navigator.geolocation.getCurrentPosition(pos=>showToast(`Location found · ${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)} (demo map)`),()=>showToast('Location permission was not granted.'),{enableHighAccuracy:true,timeout:10000});
});
document.getElementById('suggestForm').addEventListener('submit',async e=>{
  e.preventDefault(); const form=new FormData(e.currentTarget); const payload=Object.fromEntries(form.entries());
  payload.lat=payload.lat?Number(payload.lat):undefined; payload.lng=payload.lng?Number(payload.lng):undefined;
  const response=await fetch('/api/places',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); const result=await response.json();
  if(!response.ok){document.getElementById('formMessage').textContent=result.error;return;}
  dialog.close();e.currentTarget.reset();showToast('Spot submitted for community review.');await loadPlaces();
});
document.getElementById('reviewForm').addEventListener('submit',async e=>{
  e.preventDefault();const form=new FormData(e.currentTarget);const payload={rating:Number(form.get('rating')),text:form.get('text')};
  const response=await fetch(`/api/places/${encodeURIComponent(form.get('placeId'))}/reviews`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const result=await response.json();
  if(!response.ok){document.getElementById('reviewMessage').textContent=result.error;return;}
  reviewDialog.close();e.currentTarget.reset();showToast('Thanks — your review is now part of the guide.');await loadPlaces();
});
document.getElementById('rideForm').addEventListener('submit', e => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  const place = state.places.find(p => p.id === form.get('placeId'));
  if (!place) {
    document.getElementById('rideMessage').textContent = 'Select a destination before booking.';
    return;
  }
  const departure = new Date(form.get('pickupTime'));
  rideDialog.close();
  e.currentTarget.reset();
  showToast(`Demo ride booked to ${place.name} for ${departure.toLocaleString()}. No driver was contacted.`);
});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();document.getElementById('search').focus();}});
loadPlaces().catch(()=>showToast('Could not connect to the demo backend. Start the server and reload.'));
