// FIREBASE CONFIGURATION
const firebaseConfig = {
  apiKey: "AIzaSyDPF2go_SFzcGd5lH8iQEHaiUPkK0XXfTc",
  authDomain: "research-profile-d7cb2.firebaseapp.com",
  projectId: "research-profile-d7cb2",
  storageBucket: "research-profile-d7cb2.firebasestorage.app",
  messagingSenderId: "195559322890",
  appId: "1:195559322890:web:297d41b6a9b7f6f62b36f3"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

(() => {
const THEME_KEY="researchProfileVisitorTheme";
const THEMES=["sepia","cream","sand","blue","grey"];
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>{try{return crypto.randomUUID()}catch(e){return "id-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9)}};
const blank=()=>({profile:{name:"",affiliation:"",email:"",interests:"",bio:"",photo:"",links:[]},degrees:[],publications:[],settings:{i10:true,i50:true,i100:true,yearChart:true,defaultTheme:"sepia",showVisitorCount:false}, lastUpdated: null});
const oldThemes={sage:"sepia",warm:"cream",lavender:"sand"};
let data = blank(); 
let isAdmin = false;

// Helper to format month and year (Used ONLY in pop-ups now)
function formatDate(month, year) {
    if (!year) return "";
    const m = parseInt(month, 10);
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let mStr = (m >= 1 && m <= 12) ? monthNames[m - 1] + " " : "";
    return mStr + year;
}

// Helper to format the last updated date
function formatLastUpdate(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return `Last update: ${d.getDate()} ${months[d.getMonth()]}, ${d.getFullYear()}`;
}

// Helper to format visits with k/M suffixes (takes actual count directly)
function formatVisits(actualCount) {
    let total = actualCount;
    if (total >= 1000000) return (total / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (total >= 1000) return (total / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return total.toString();
}

// Sort function for citing papers (Newest to Oldest)
function sortCitations(list) {
    return [...list].sort((a, b) => {
        const yearA = parseInt(a.year, 10) || 0;
        const yearB = parseInt(b.year, 10) || 0;
        if (yearA !== yearB) return yearB - yearA;
        const monthA = parseInt(a.month, 10) || 0;
        const monthB = parseInt(b.month, 10) || 0;
        return monthB - monthA;
    });
}

// Global Visit Counter Logic (Migrates old *103 to base actual, then +13 per visit)
function countVisit() {
    if(!$("profileName")) return; // Only on public page
    if(!sessionStorage.getItem("rpVisitCounted")) {
        const ref = db.collection("stats").doc("visits");
        db.runTransaction((transaction) => {
            return transaction.get(ref).then((doc) => {
                if (!doc.exists) {
                    transaction.set(ref, { count: 13, isBase13: true });
                } else {
                    const d = doc.data();
                    if (d.isBase13) {
                        transaction.update(ref, { count: firebase.firestore.FieldValue.increment(13) });
                    } else {
                        const newTotal = (d.count || 0) * 103 + 13;
                        transaction.set(ref, { count: newTotal, isBase13: true }, { merge: true });
                    }
                }
            });
        }).then(() => {
            sessionStorage.setItem("rpVisitCounted", "1");
        }).catch(e => console.log("Visit count failed:", e));
    }
}

// Fetch live data from Firebase
function initCloudData() {
  // Listen to main data
  db.collection("profile").doc("mainData").onSnapshot((doc) => {
    if (doc.exists) {
      data = normalize(doc.data());
    } else {
      data = blank(); // First time, empty data
    }
    if($("profileName")) renderPublic();
    if($("adminDegreeList")) renderAdminLists();
    if(isAdmin) {
        const currentBio = $("profileForm").elements.bio.value;
        if(!currentBio) {
            fillForm($("profileForm"),data.profile); 
            renderLinkEditor();
            if(data.profile.photo){$("photoPreview").src=data.profile.photo;$("photoPreview").hidden=false}
        }
        if($("settingsForm").elements.i10) {
            $("settingsForm").elements.i10.checked=data.settings.i10;
            $("settingsForm").elements.i50.checked=data.settings.i50;
            $("settingsForm").elements.i100.checked=data.settings.i100;
            $("settingsForm").elements.yearChart.checked=data.settings.yearChart;
            $("settingsForm").elements.showVisitorCount.checked=data.settings.showVisitorCount;
            $("defaultTheme").value=data.settings.defaultTheme||"sepia";
        }
    }
    if($("profileName")) checkHash();
  });

  // Listen to Visit stats
  db.collection("stats").doc("visits").onSnapshot((doc) => {
    const el = $("visitorCount");
    if(el) {
        const d = doc.exists ? doc.data() : {};
        const raw = d.count || 0;
        const actual = d.isBase13 ? raw : raw * 103;
        el.textContent = "Visits: " + formatVisits(actual);
    }
  });
}

function normalize(raw){
  const base=blank(),r=(raw&&typeof raw==="object")?raw:{};
  const d={...base,...r};
  d.profile={...base.profile,...(r.profile||{})};
  d.profile.links=Array.isArray(d.profile.links)?d.profile.links.filter(x=>x&&typeof x==="object"):[];
  d.settings={...base.settings,...(r.settings||{})};
  const th=oldThemes[d.settings.defaultTheme]||d.settings.defaultTheme;
  d.settings.defaultTheme=THEMES.includes(th)?th:"sepia";
  d.settings.showVisitorCount=!!d.settings.showVisitorCount;
  d.degrees=Array.isArray(r.degrees)?r.degrees.filter(x=>x&&typeof x==="object").map(x=>({...x,id:x.id||uid()})):[];
  d.publications=Array.isArray(r.publications)?r.publications.filter(x=>x&&typeof x==="object").map(p=>({...p,id:p.id||uid(),citingPapers:Array.isArray(p.citingPapers)?p.citingPapers:[]})):[];
  return d;
}

function save(){
  const btn = document.querySelector('button[type="submit"]');
  if(btn && !btn.classList.contains('check-row')) { btn.textContent = "Saving..."; }
  
  if(isAdmin) {
      data.lastUpdated = new Date().toISOString();
  }

  db.collection("profile").doc("mainData").set(data).then(() => {
    toast("Saved to Cloud successfully!");
    if(btn) setTimeout(()=>{ if(btn.id==='degreeSubmitBtn') btn.textContent="Add degree"; else if(btn.id==='citationSubmitBtn') btn.textContent="Add citing paper"; else btn.textContent="Save profile"; }, 500);
    if($("profileName")) renderPublic();
    renderAdminLists();
  }).catch(err => {
    toast("Error saving: " + err.message);
    if(btn) btn.textContent = "Save";
  });
}

function toast(t){const el=$("toast");if(!el)return;el.textContent=t;el.classList.add("show");clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.remove("show"),2400)}
function normUrl(v){v=String(v||"").trim();if(!v)return "";return /^[a-z][a-z0-9+.-]*:/i.test(v)?v:"https://"+v}
function gdriveView(url){
  url=String(url||"").trim();
  if(!url)return "";
  let m=url.match(/drive\.google\.com\/file\/d\/([^\/?#]+)/i);
  if(m)return "https://drive.google.com/file/d/"+m[1]+"/view";
  m=url.match(/drive\.google\.com\/open\?(?:[^#]*&)?id=([^&#]+)/i);
  if(m)return "https://drive.google.com/file/d/"+m[1]+"/view";
  m=url.match(/drive\.google\.com\/uc\?(?:[^#]*&)?id=([^&#]+)/i);
  if(m)return "https://drive.google.com/file/d/"+m[1]+"/view";
  return url;
}
function linkOpen(url){return gdriveView(normUrl(url))}
function has(v){return !!String(v||"").trim()}
function sig(){return Array.from(arguments).map(x=>String(x||"").trim().toLowerCase().replace(/\s+/g," ")).join("|")}
function citing(pub){return pub.citingPapers||[]}
function counts(){return data.publications.map(p=>citing(p).length)}
function hIndex(){const a=[...counts()].sort((x,y)=>y-x);let h=0;a.forEach((v,i)=>{if(v>=i+1)h=i+1});return h}
function metrics(){const a=counts();return {total:a.reduce((x,y)=>x+y,0),h:hIndex(),i10:a.filter(x=>x>=10).length,i50:a.filter(x=>x>=50).length,i100:a.filter(x=>x>=100).length}}
function isPreprint(p){return p.type==="Preprint"}
function isConference(p){return p.type==="Conference paper"}
function isOtherNotIndexed(p){return !isPreprint(p)&&!isConference(p)&&has(p.doi)&&!has(p.wos)&&!has(p.pubmed)&&!has(p.pmc)&&!has(p.scopus)}
function matchesFilter(p,k){
  if(k==="wos")return has(p.wos);
  if(k==="pubmed")return has(p.pubmed);
  if(k==="pmc")return has(p.pmc);
  if(k==="scopus")return has(p.scopus);
  if(k==="other")return isOtherNotIndexed(p);
  if(k==="preprint")return isPreprint(p);
  if(k==="conference")return isConference(p);
  return false;
}
function formatAuthors(raw,style){
  let rawAuthors = String(raw||"").trim();
  let authors = [];
  if (rawAuthors.includes(";")) {
      authors = rawAuthors.split(";").map(x=>x.trim()).filter(Boolean);
  } else {
      let commaParts = rawAuthors.split(",").map(x=>x.trim()).filter(Boolean);
      if (commaParts.length === 2 && commaParts[1].length < 15) {
          authors = [rawAuthors]; 
      } else {
          authors = commaParts; 
      }
  }
  
  authors = authors.map(a => {
    let surname = "", initials = "";
    if (a.includes(",")) {
      let parts = a.split(",");
      surname = parts[0].trim();
      let rest = parts.slice(1).join(",").trim();
      if (rest.length <= 4 && !/[\s\.]/.test(rest) && /^[A-Z]+$/.test(rest)) {
        initials = rest;
      } else {
        let initialParts = rest.replace(/\./g, ' ').replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean);
        initials = initialParts.map(x => (x.match(/[A-Za-z]/) || [''])[0]).join('').toUpperCase();
      }
    } else {
      let parts = a.trim().split(/\s+/);
      if (parts.length === 1) {
        surname = parts[0];
      } else {
        surname = parts.pop();
        initials = parts.map(p => (p.match(/[A-Za-z]/) || [''])[0]).join('').toUpperCase();
      }
    }
    return { surname, initials };
  }).filter(a => a.surname);
  
  const max = (style === "AMA" ? 3 : (style === "Vancouver" || style === "NLM" ? 6 : 99));
  const shown = authors.slice(0, max).map(a => `${esc(a.surname)} ${esc(a.initials)}`);
  if (authors.length > max) shown.push("et al");
  
  if (style === "APA" || style === "Harvard" || style === "Elsevier-Harvard") {
    const names = authors.map(a => {
      let initStr = a.initials.split("").map(i => esc(i) + ".").join(" ");
      return `${esc(a.surname)}, ${initStr}`;
    });
    if (style === "APA") {
      if (names.length > 1) return names.slice(0, -1).join(", ") + ", & " + names.at(-1);
      return names[0] || "";
    }
    if (names.length > 1) return names.slice(0, -1).join(", ") + " and " + names.at(-1);
    return names[0] || "";
  }
  return shown.join(", ");
}
function citation(p,style){
 const title=esc(p.title||"Untitled article"), year=esc(p.year||"n.d.");
 const jFull = p.journal ? esc(p.journal) : esc(p.journalAbbrev || "");
 const jAbbr = p.journalAbbrev ? esc(p.journalAbbrev) : esc(p.journal || "");
 const vol=esc(p.volume||""), issue=p.issue?`(${esc(p.issue)})`:"", pages=esc(p.pages||""), doi=esc(normUrl(p.doi));
 const apaAuthors=formatAuthors(p.authors,"APA"), shortAuthors=formatAuthors(p.authors,style);
 
 if(style==="APA")return `${apaAuthors} (${year}). ${title}. <i>${jFull}</i>${vol?`, ${vol}`:""}${issue?`${issue}`:""}${pages?`, ${pages}`:""}.${doi?` ${doi}`:""}`;
 if(style==="AMA")return `${shortAuthors}. ${title}. <i>${jAbbr}</i>. ${year}${vol?`;${vol}`:""}${issue?`${issue}`:""}${pages?`:${pages}`:""}.${doi?` doi:${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i,"")}`:""}`;
 if(style==="Vancouver")return `${shortAuthors}. ${title}. ${jAbbr}. ${year}${vol?`;${vol}`:""}${issue?`${issue}`:""}${pages?`:${pages}`:""}.${doi?` doi:${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i,"")}`:""}`;
 if(style==="NLM")return `${shortAuthors}. ${title}. ${jAbbr}. ${year}${vol?`;${vol}`:""}${issue?`${issue}`:""}${pages?`:${pages}`:""}.${doi?` doi:${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i,"")}.`:""}${has(p.pubmed)?` PMID: ${esc(p.pubmed).replace(/\D/g,"")}.`:""}${has(p.pmc)?` PMCID: ${esc(p.pmc).toUpperCase().replace(/^.*(PMC\d+).*$/,"$1")}.`:""}`;
 if(style==="Harvard")return `${formatAuthors(p.authors,"Harvard")} (${year}) '${title}', <i>${jFull}</i>${vol?`, ${vol}`:""}${issue?`${issue}`:""}${pages?`, pp. ${pages}`:""}.${doi?` ${doi}`:""}`;
 return `${formatAuthors(p.authors,"Elsevier-Harvard")}, ${year}. ${title}. <i>${jAbbr}</i>${vol?` ${vol}`:""}${issue?`${issue}`:""}${pages?`, ${pages}`:""}.${doi?` ${doi}`:""}`;
}
function styleBlocks(p){return ["APA","AMA","Vancouver","Harvard","Elsevier-Harvard","NLM"].map(s=>`<div class="citation-block"><div class="citation-style">${s}</div><div class="citation-text">${citation(p,s)}</div><button class="copy-btn" data-copy="${encodeURIComponent(citation(p,s).replace(/<[^>]*>?/gm, ''))}">Copy ${s}</button></div>`).join("")}

function renderPublic(){
 if(!$("profileName"))return;
 const p=data.profile||blank().profile;
 $("profileName").textContent=p.name||"Your Full Name";
 $("profileAffiliation").textContent=p.affiliation||"Department / Institution · City, Country";
 $("profileEmail").textContent=p.email||"your.email@university.edu";
 $("profileInterests").textContent=p.interests||"Research interests will appear here";
 $("profileBio").textContent=p.bio||"Your professional biography will appear here.";
 const av=$("avatar");av.innerHTML=p.photo?`<img src="${p.photo}" alt="Profile photo">`:"Your<br>Photo";
 $("socialLinks").innerHTML=(p.links||[]).filter(x=>has(x.title)&&has(x.url)).map(x=>`<a href="${esc(normUrl(x.url))}" target="_blank" rel="noopener">${esc(x.title)} ↗</a>`).join("")||"<span class='muted'>Profile links will appear here</span>";
 
 // Render Last Update
 const lu = $("lastUpdate");
 if(lu) lu.textContent = data.lastUpdated ? formatLastUpdate(data.lastUpdated) : "Last update: " + formatLastUpdate(new Date().toISOString());

 const m=metrics();let bits=[["Total citations",m.total],["h-index",m.h]];
 if(data.settings.i10&&m.i10)bits.push(["i10-index",m.i10]);
 if(data.settings.i50&&m.i50)bits.push(["i50-index",m.i50]);
 if(data.settings.i100&&m.i100)bits.push(["i100-index",m.i100]);
 $("metricsMini").innerHTML=bits.map(([a,b])=>`<div class="metric-mini"><strong>${b}</strong><span>${a}</span></div>`).join("");
 
 const sortedDegrees = [...data.degrees].sort((a, b) => {
     const yearA = parseInt(a.year, 10) || 0;
     const yearB = parseInt(b.year, 10) || 0;
     if (yearA === 0 && yearB === 0) return 0;
     if (yearA === 0) return 1;
     if (yearB === 0) return -1;
     return yearB - yearA;
 });

 $("degreeList").innerHTML=sortedDegrees.length?sortedDegrees.map(d=>`<div class="degree-item"><strong>${esc(d.degree||"Academic degree")}</strong><p>${esc([d.department,d.university].filter(Boolean).join(" · "))}</p><p>${esc(d.year||"")}</p>${has(d.title)?`<p class="degree-title">Title: ${esc(d.title)}</p>`:""}${(has(d.pdfData)||has(d.pdfUrl))?`<button type="button" class="degree-fulltext" data-degree-read="${esc(d.id)}">Full text</button>`:""}</div>`).join(""):"<p class='muted'>Academic qualifications will appear here.</p>";
 renderPublicationList();renderCharts();
}
function renderPublicationList(){
 if(!$("publicationList"))return;
 const q=($("searchInput")?.value||"").toLowerCase();
 const sort=$("sortSelect")?.value||"none";
 const active=[...document.querySelectorAll(".filter-chip.active")].map(b=>b.dataset.filter).filter(x=>x&&x!=="all");
 let arr=data.publications.filter(p=>[p.title,p.journal,p.authors,p.abstract,p.type].join(" ").toLowerCase().includes(q));
 if(active.length)arr=arr.filter(p=>active.some(k=>matchesFilter(p,k)));
 
 if(sort==="citedHigh")arr=[...arr].sort((a,b)=>citing(b).length-citing(a).length);
 else if(sort==="citedLow")arr=[...arr].sort((a,b)=>citing(a).length-citing(b).length);
 else if(sort==="newest"){
     arr=[...arr].sort((a,b)=>{
         const yA = parseInt(a.year, 10) || 0;
         const yB = parseInt(b.year, 10) || 0;
         if (yA !== yB) return yB - yA;
         return (parseInt(b.month, 10)||0) - (parseInt(a.month, 10)||0);
     });
 }
 else if(sort==="oldest"){
     arr=[...arr].sort((a,b)=>{
         const yA = parseInt(a.year, 10) || 0;
         const yB = parseInt(b.year, 10) || 0;
         if (yA !== yB) return yA - yB;
         return (parseInt(a.month, 10)||0) - (parseInt(b.month, 10)||0);
     });
 }
 
 $("publicationCount").textContent=`${arr.length} publication${arr.length===1?"":"s"}`;
 $("publicationList").innerHTML=arr.length?arr.map(p=>{
     const volIssuePages = p.volume ? `${p.volume}${p.issue ? `(${p.issue})` : ""}${p.pages ? `:${p.pages}` : ""}` : (p.pages ? p.pages : "");
     const metaStr = [p.journal, volIssuePages].filter(Boolean).join(" · ");

     return `<article class="pub-item"><div class="pub-row"><div><div class="pub-type">${esc(p.type||"Publication")}</div><a href="#" class="pub-title" data-detail="${esc(p.id)}">${esc(p.title||"Untitled publication")}</a><div class="pub-meta">${esc(metaStr)}</div><div class="pub-actions"><button data-cite="${esc(p.id)}">Cite</button><button data-cited="${esc(p.id)}">Cited papers (${citing(p).length})</button><button data-db="${esc(p.id)}">Major database links</button><button data-article="${esc(p.id)}">Read full article</button><button data-share="${esc(p.id)}">Share</button></div></div><div class="pub-count">${citing(p).length}</div><div class="pub-year">${esc(p.year||"—")}</div></div></article>`;
 }).join(""):"<div class='empty-state'>No publications match the selected filter.</div>";
}
function renderCharts(){
 if(!$("citationChart"))return;
 const years={};data.publications.forEach(p=>citing(p).forEach(c=>{if(c.year)years[c.year]=(years[c.year]||0)+1}));
 const sorted=Object.keys(years).sort((a,b)=>+a-+b).slice(-6);const max=Math.max(1,...sorted.map(y=>years[y]));
 $("citationChart").innerHTML=data.settings.yearChart&&sorted.length?sorted.map(y=>`<div class="bar-col"><span class="bar-value">${years[y]}</span><div class="bar" style="height:${Math.max(3,years[y]/max*100)}%"></div></div>`).join(""):"<div class='empty-state'>Citation-year data will appear here.</div>";
 $("citationChartLabels").innerHTML=data.settings.yearChart&&sorted.length?sorted.map(y=>`<span>${esc(y)}</span>`).join(""):"";
 
 const validPubs = data.publications.filter(p => p.type !== "Preprint" && p.type !== "Conference paper");
 
 const qs=["Q1","Q2","Q3","Q4","None"],colors=["#7fa38e","#8fa8bd","#d9a56a","#a89cc4","#c98880"],cnt=qs.map(q=>validPubs.filter(p=>(p.quartile||"None")===q).length),total=cnt.reduce((a,b)=>a+b,0);
 
 let start=0;const stops=cnt.map((v,i)=>{let end=start+(total?v/total*100:20);const s=`${colors[i]} ${start}% ${end}%`;start=end;return s});
 $("quartileChart").innerHTML=`<div class="pie" style="background:conic-gradient(${stops.join(",")})"></div>`;
 $("quartileLegend").innerHTML=qs.map((q,i)=>`<span><i class="dot" style="background:${colors[i]}"></i>${q} (${cnt[i]})</span>`).join("");
 
 const idx=[["Web of Science","wos"],["PubMed","pubmed"],["PubMed Central","pmc"],["Scopus","scopus"],["Other / not indexed","other"],["Preprint","preprint"],["Conference paper","conference"]];
 $("indexingList").innerHTML=idx.map(([label,k])=>`<div class="index-row"><span>${label}</span><strong>${data.publications.filter(p=>matchesFilter(p,k)).length}</strong></div>`).join("");
}
function openDialog(id,title,html){$(id==="simpleDialog"?"simpleTitle":"detailContent").textContent=id==="simpleDialog"?title:"";if(id==="simpleDialog")$("simpleContent").innerHTML=html;else $("detailContent").innerHTML=html;$(id).showModal()}
function getPub(id){return data.publications.find(p=>p.id===id)}
function openArticle(p){
  if(has(p.pdfData)){window.open("reader.html?type=publication&id="+encodeURIComponent(p.id),"_blank","noopener");return}
  const url=p.pdf||p.articleUrl;
  if(url){window.open(linkOpen(url),"_blank","noopener");return}
  openDialog("simpleDialog","ARTICLE ACCESS","<p class='muted'>No PDF has been attached and no article landing-page link has been added for this publication.</p>");
}

function checkHash() {
    const hash = window.location.hash;
    if (hash && hash.startsWith("#publication-")) {
        const id = decodeURIComponent(hash.replace("#publication-", ""));
        const p = getPub(id);
        if (p) {
            const infoRows = [
                p.authors ? `<div class="detail-info-row"><span>Authors:</span> ${esc(p.authors)}</div>` : '',
                p.journal ? `<div class="detail-info-row"><span>Journal:</span> ${esc(p.journal)}</div>` : '',
                p.publisher ? `<div class="detail-info-row"><span>Publisher:</span> ${esc(p.publisher)}</div>` : '',
                (p.volume || p.issue || p.pages) ? `<div class="detail-info-row"><span>Volume / Issue / Pages:</span> ${esc(p.volume || '')}${p.issue ? ' / ' + esc(p.issue) : ''}${p.pages ? ' / ' + esc(p.pages) : ''}</div>` : '',
                p.year ? `<div class="detail-info-row"><span>Publication year:</span> ${esc(formatDate(p.month, p.year))}</div>` : '',
                p.quartile ? `<div class="detail-info-row"><span>Quartile:</span> ${esc(p.quartile)}</div>` : ''
            ].filter(Boolean).join('');

            openDialog("detailDialog", "", `
                <div class="detail-type">${esc(p.type || "Publication")}</div>
                <h2 class="detail-title">${esc(p.title)}</h2>
                <div class="detail-info-box">${infoRows}</div>
                <h3 class="detail-subheading">Abstract</h3>
                <p class="detail-abstract">${esc(p.abstract || "No abstract provided.")}</p>
                <h3 class="detail-subheading">Citation records</h3>
                <p class="detail-citations-count">${citing(p).length} citing-paper record(s) listed.</p>
            `);
        }
    }
}

document.addEventListener("click",e=>{
 const close=e.target.closest("[data-close]");if(close){const d=$(close.dataset.close);if(d&&d.open)d.close();return}
 const c=e.target.closest("[data-copy]");if(c){navigator.clipboard?.writeText(decodeURIComponent(c.dataset.copy)).then(()=>toast("Citation copied")).catch(()=>toast("Copy is unavailable in this browser"));return}
 const dr=e.target.closest("[data-degree-read]");
 if(dr){
   e.preventDefault();
   const d=data.degrees.find(x=>x.id===dr.dataset.degreeRead);
   if(d&&has(d.pdfData)){window.open("reader.html?type=degree&id="+encodeURIComponent(d.id),"_blank","noopener");return}
   if(d&&has(d.pdfUrl)){window.open(linkOpen(d.pdfUrl),"_blank","noopener");return}
   toast("No full-text link is set for this degree");
   return;
 }
 const b=e.target.closest("[data-detail],[data-cite],[data-cited],[data-db],[data-article],[data-share]");if(!b)return;
 const p=getPub(b.dataset.detail||b.dataset.cite||b.dataset.cited||b.dataset.db||b.dataset.article||b.dataset.share);if(!p)return;e.preventDefault();
 
 if(b.dataset.detail) {
    const infoRows = [
        p.authors ? `<div class="detail-info-row"><span>Authors:</span> ${esc(p.authors)}</div>` : '',
        p.journal ? `<div class="detail-info-row"><span>Journal:</span> ${esc(p.journal)}</div>` : '',
        p.publisher ? `<div class="detail-info-row"><span>Publisher:</span> ${esc(p.publisher)}</div>` : '',
        (p.volume || p.issue || p.pages) ? `<div class="detail-info-row"><span>Volume / Issue / Pages:</span> ${esc(p.volume || '')}${p.issue ? ' / ' + esc(p.issue) : ''}${p.pages ? ' / ' + esc(p.pages) : ''}</div>` : '',
        p.year ? `<div class="detail-info-row"><span>Publication year:</span> ${esc(formatDate(p.month, p.year))}</div>` : '',
        p.quartile ? `<div class="detail-info-row"><span>Quartile:</span> ${esc(p.quartile)}</div>` : ''
    ].filter(Boolean).join('');

    openDialog("detailDialog", "", `
        <div class="detail-type">${esc(p.type || "Publication")}</div>
        <h2 class="detail-title">${esc(p.title)}</h2>
        <div class="detail-info-box">${infoRows}</div>
        <h3 class="detail-subheading">Abstract</h3>
        <p class="detail-abstract">${esc(p.abstract || "No abstract provided.")}</p>
        <h3 class="detail-subheading">Citation records</h3>
        <p class="detail-citations-count">${citing(p).length} citing-paper record(s) listed.</p>
    `);
 }
 
 if(b.dataset.cite)openDialog("simpleDialog","CITATION STYLES",styleBlocks(p));
 if(b.dataset.cited){
    const list=sortCitations(citing(p)); 
    openDialog("simpleDialog","PAPERS CITING THIS PUBLICATION",list.length?list.map((c,i)=>`<div class="citation-block"><strong>${i+1}. ${esc(c.title)}</strong><p class="pub-meta">${esc([c.journal,formatDate(c.month, c.year)].filter(Boolean).join(" · "))}</p>${has(c.url)?`<a href="${esc(normUrl(c.url))}" target="_blank" rel="noopener">Open citing paper ↗</a>`:""}</div>`).join(""):"<p class='muted'>No citing-paper records have been added.</p>")
 }
 
 if(b.dataset.db){
    const fields=[["Crossref (DOI)",p.doi],["PubMed",p.pubmed],["PMC",p.pmc],["Scopus",p.scopus],["Web of Science",p.wos]].filter(x=>has(x[1]));
    const html = fields.length ? `<div class="db-pill-container">` + fields.map(([n,v])=>`<a href="${esc(normUrl(v))}" target="_blank" rel="noopener" class="db-pill">${n}</a>`).join("") + `</div>` : "<p class='muted'>No database identifiers or links have been added.</p>";
    openDialog("simpleDialog","MAJOR DATABASE LINKS", html);
 }
 
 if(b.dataset.article)openArticle(p);
 
 if(b.dataset.share){
    const url = location.href.split("#")[0] + `#publication-${encodeURIComponent(p.id)}`;
    const textarea = document.createElement('textarea');
    textarea.value = url;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    toast("Publication link copied to clipboard!");
    
    if(navigator.share) {
        navigator.share({title: p.title, url: url}).catch(()=>{});
    }
 }
});

function renderAdminLists(){
 if(!$("adminDegreeList"))return;
 $("adminDegreeList").innerHTML=data.degrees.map(d=>`<div class="admin-record"><div><strong>${esc(d.degree||"Degree")} · ${esc(d.year||"")}</strong><small>${esc([d.department,d.university,d.title].filter(Boolean).join(" · "))}${has(d.pdfData)?" · PDF attached":(has(d.pdfUrl)?" · Drive link set":"")}</small></div><div class="record-actions"><button data-edit-degree="${esc(d.id)}">Edit</button><button data-del-degree="${esc(d.id)}">Delete</button></div></div>`).join("")||"<p class='tiny-muted'>No degrees added yet.</p>";
 $("adminPublicationList").innerHTML=data.publications.map(p=>`<div class="admin-record"><div><strong>${esc(p.title||"Untitled")}</strong><small>${esc([formatDate(p.month, p.year),p.journal].filter(Boolean).join(" · "))} · ${citing(p).length} citations${has(p.pdfData)?" · PDF attached":(has(p.pdf)?" · link set":"")}</small></div><div class="record-actions"><button data-edit-pub="${esc(p.id)}">Edit</button><button data-del-pub="${esc(p.id)}">Delete</button></div></div>`).join("")||"<p class='tiny-muted'>No publications added yet.</p>";
 
 if($("adminCitationGroupedList")){
    $("adminCitationGroupedList").innerHTML = data.publications.map(p => {
        const cites = sortCitations(citing(p));
        const citesHtml = cites.map((c) => {
            const originalIdx = p.citingPapers.indexOf(c);
            return `
            <div class="admin-record" style="background:#ffffff; border:1px solid var(--line); margin-bottom:8px; box-shadow:0 2px 5px rgba(0,0,0,0.03);">
                <div>
                    <strong>${esc(c.title)}</strong>
                    <small>${esc(formatDate(c.month, c.year))} · ${esc(c.journal || '')}</small>
                </div>
                <div class="record-actions">
                    <button data-edit-cite="${esc(p.id)}:${originalIdx}">Edit</button>
                    <button data-del-cite="${esc(p.id)}:${originalIdx}">Delete</button>
                </div>
            </div>
        `;
        }).join('');

        return `
            <div class="citation-card panel" style="margin-bottom:15px; padding:15px; background:var(--soft); border:1px solid var(--line);">
                <div class="citation-header" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
                    <strong style="font-size:13px; padding-right:15px;">${esc(p.title)}</strong>
                    <span class="muted" style="white-space:nowrap; font-size:11px;">${cites.length} citations ▼</span>
                </div>
                <div class="citation-body" hidden style="margin-top:15px; border-top:1px solid var(--line); padding-top:15px;">
                    ${citesHtml || '<p class="tiny-muted" style="margin-bottom:15px;">No citing papers added yet.</p>'}
                    <div class="form-slot"></div>
                    <button class="secondary-btn" style="margin-top:10px;" data-add-cite-btn="${esc(p.id)}">+ Add citing paper</button>
                </div>
            </div>
        `;
    }).join('') || '<p class="tiny-muted">No publications added yet.</p>';
 }
}
function linkRow(link={title:"",url:""}){return `<div class="repeat-row"><input aria-label="Link title" placeholder="Link title (e.g. ORCID)" value="${esc(link.title)}"><input aria-label="Profile URL" placeholder="URL (https://…)" value="${esc(link.url)}"><button type="button" class="remove-link">Remove</button></div>`}
function renderLinkEditor(){if(!$("profileLinkEditor"))return;$("profileLinkEditor").innerHTML=(data.profile.links||[]).map(linkRow).join("")||linkRow()}
function formObj(form){return Object.fromEntries(new FormData(form).entries())}
function fillForm(form,obj){Object.entries(obj||{}).forEach(([k,v])=>{if(form.elements[k])form.elements[k].value=v??""})}
function updatePubPdfLabel(){const f=$("publicationForm");if(!f||!$("pubPdfName"))return;const n=f.elements.pdfName.value;$("pubPdfName").textContent=n?("Attached: "+n):"No PDF attached"}
function updateDegreePdfLabel(){const f=$("degreeForm");if(!f||!$("degreePdfName"))return;const n=f.elements.pdfName.value;$("degreePdfName").textContent=n?("Attached: "+n):"No PDF attached"}
function resetPubForm(){const f=$("publicationForm");if(!f)return;f.reset();f.elements.id.value="";$("publicationFormTitle").textContent="Add publication";f.classList.add("hidden");updatePubPdfLabel()}
function resetDegreeForm(){const f=$("degreeForm");if(!f)return;f.reset();const b=$("degreeSubmitBtn");if(b)b.textContent="Add degree";const c=$("cancelDegreeEdit");if(c)c.classList.add("hidden");updateDegreePdfLabel()}
function resetCitationForm(){
    const f=$("citationForm");if(!f)return;
    f.reset();
    f.elements.citeIndex.value="";
    const b=$("citationSubmitBtn");if(b)b.textContent="Add citing paper";
    const c=$("cancelCitation");if(c)c.classList.add("hidden");
    f.classList.add("hidden");
    const safeContainer=$("citationFormContainer");
    if(safeContainer) safeContainer.appendChild(f);
}
function findDupPub(candidate,ignoreId){
 const t=sig(candidate.title),y=sig(candidate.year),doi=sig(candidate.doi);
 return data.publications.find(p=>p.id!==ignoreId&&((t&&sig(p.title)===t&&y===sig(p.year))||(doi&&sig(p.doi)===doi)));
}
function degreeSig(d){return sig(d.degree,d.year,d.university,d.title,d.department)}
function readPdf(file,onDone){
 if(!file)return;
 if(!(file.type==="application/pdf"||/\.pdf$/i.test(file.name))){toast("Please choose a PDF file");return}
 if(file.size>1.5*1024*1024){toast("Please choose a PDF under 1.5 MB in this prototype");return}
 const reader=new FileReader();
 reader.onload=()=>onDone(reader.result,file.name);
 reader.readAsDataURL(file);
}
function applyTheme(t){document.body.classList.remove(...THEMES.map(x=>"theme-"+x));document.body.classList.add("theme-"+t)}
function initTheme(){
 const sel=$("visitorTheme");if(!sel)return;
 let t=localStorage.getItem(THEME_KEY)||data.settings.defaultTheme;
 if(!THEMES.includes(t))t="sepia";
 sel.value=t;applyTheme(t);
 sel.onchange=()=>{applyTheme(sel.value);try{localStorage.setItem(THEME_KEY,sel.value)}catch(e){}};
}
function initAdmin(){
 if(!$("profileForm"))return;
 isAdmin = true;
 document.querySelectorAll(".admin-tab").forEach(btn=>btn.onclick=()=>{
  document.querySelectorAll(".admin-tab,.tab-pane").forEach(x=>x.classList.remove("active"));
  btn.classList.add("active");
  const pane=$("tab-"+btn.dataset.tab);if(pane)pane.classList.add("active");
 });
 fillForm($("profileForm"),data.profile);renderLinkEditor();
 if(data.profile.photo){$("photoPreview").src=data.profile.photo;$("photoPreview").hidden=false}
 
 $("profileForm").onsubmit=e=>{
  e.preventDefault();
  const old=data.profile,rows=[...$("profileLinkEditor").querySelectorAll(".repeat-row")],links=[],seen=new Set();let dropped=false;
  rows.forEach(r=>{const title=r.children[0].value.trim(),url=r.children[1].value.trim();if(!title||!url)return;const k=normUrl(url).toLowerCase();if(seen.has(k)){dropped=true;return}seen.add(k);links.push({title,url})});
  data.profile={...old,...formObj(e.target),photo:old.photo,links};
  save(); if(dropped)toast("Profile saved — duplicate link skipped");
 };
 $("addProfileLink").onclick=()=>{$("profileLinkEditor").insertAdjacentHTML("beforeend",linkRow())};
 $("profileLinkEditor").onclick=e=>{if(e.target.classList.contains("remove-link"))e.target.parentElement.remove()};
 $("photoFile").onchange=e=>{const file=e.target.files[0];if(!file)return;if(file.size>1.5*1024*1024){toast("Please choose an image under 1.5 MB");e.target.value="";return}const reader=new FileReader();reader.onload=()=>{data.profile.photo=reader.result;$("photoPreview").src=reader.result;$("photoPreview").hidden=false;save()};reader.readAsDataURL(file);e.target.value=""};
 $("removePhoto").onclick=()=>{data.profile.photo="";$("photoPreview").hidden=true;$("photoFile").value="";save()};

 $("degreePdfFile").onchange=e=>{const file=e.target.files[0];readPdf(file,(d,n)=>{const f=$("degreeForm");f.elements.pdfData.value=d;f.elements.pdfName.value=n;updateDegreePdfLabel();toast("PDF attached — remember to add/update the degree")});e.target.value=""};
 $("removeDegreePdf").onclick=()=>{const f=$("degreeForm");f.elements.pdfData.value="";f.elements.pdfName.value="";updateDegreePdfLabel();toast("PDF removed — add/update the degree to apply")};
 $("cancelDegreeEdit").onclick=resetDegreeForm;
 $("degreeForm").onsubmit=e=>{
  e.preventDefault();
  const f=e.target,o=formObj(f),id=(o.id||"").trim();
  if(!has(o.degree)){toast("Enter a degree name");return}
  const rec={id:id||uid(),degree:o.degree||"",year:o.year||"",department:o.department||"",university:o.university||"",title:o.title||"",pdfUrl:o.pdfUrl||"",pdfData:o.pdfData||"",pdfName:o.pdfName||""};
  if(data.degrees.some(d=>d.id!==rec.id&&degreeSig(d)===degreeSig(rec))){toast("This degree entry already exists");return}
  if(id){const i=data.degrees.findIndex(d=>d.id===id);if(i>-1)data.degrees[i]=rec;else data.degrees.push(rec)}else data.degrees.push(rec);
  save();
  resetDegreeForm();
 };

 $("newPublicationBtn").onclick=()=>{resetPubForm();$("publicationForm").classList.remove("hidden");$("publicationForm").scrollIntoView({behavior:"smooth",block:"start"})};
 $("cancelPublication").onclick=resetPubForm;
 $("pubPdfFile").onchange=e=>{const file=e.target.files[0];readPdf(file,(d,n)=>{const f=$("publicationForm");f.elements.pdfData.value=d;f.elements.pdfName.value=n;updatePubPdfLabel();toast("PDF attached — remember to save the publication")});e.target.value=""};
 $("removePubPdf").onclick=()=>{const f=$("publicationForm");f.elements.pdfData.value="";f.elements.pdfName.value="";updatePubPdfLabel();toast("PDF removed — save the publication to apply")};
 $("publicationForm").onsubmit=e=>{
  e.preventDefault();
  const f=e.target,o=formObj(f),id=(o.id||"").trim()||uid(),old=getPub(id)||{};
  const pub={...old,...o,id,citingPapers:old.citingPapers||[]};
  if(!has(pub.title)){toast("Please enter a publication title");return}
  if(findDupPub(pub,id)){toast("Duplicate publication — same title/year or DOI already exists");return}
  data.publications=data.publications.filter(p=>p.id!==id);
  data.publications.push(pub);
  save();
  resetPubForm();
 };
 
 $("cancelCitation").onclick=resetCitationForm;
 $("citationForm").onsubmit=e=>{
  e.preventDefault();
  const o=formObj(e.target),p=getPub(o.publicationId);
  if(!p){toast("Choose a publication first");return}
  const idx=o.citeIndex;
  const citeData={title:o.title,month:o.month,year:o.year,journal:o.journal,url:o.url};
  
  const existingIdx = (idx !== "" && idx !== undefined) ? parseInt(idx, 10) : -1;
  const newTitleSig = sig(o.title);
  const newUrlNorm = has(o.url) ? normUrl(o.url).toLowerCase() : "";

  const isDup = p.citingPapers.some((c, i) => {
      if (i === existingIdx) return false;
      const sameTitle = newTitleSig && sig(c.title) === newTitleSig;
      const sameUrl = newUrlNorm && has(c.url) && normUrl(c.url).toLowerCase() === newUrlNorm;
      return sameTitle || sameUrl;
  });

  if (isDup) {
      toast("This title or URL already exists for this paper.");
      return;
  }

  if(existingIdx > -1){
      p.citingPapers[existingIdx]=citeData;
  }else{
      p.citingPapers.push(citeData);
  }
  
  save();
  resetCitationForm();
 };
 
 $("settingsForm").onsubmit=e=>{
  e.preventDefault();const f=e.target;
  data.settings={...data.settings,i10:f.elements.i10.checked,i50:f.elements.i50.checked,i100:f.elements.i100.checked,yearChart:f.elements.yearChart.checked,showVisitorCount:f.elements.showVisitorCount.checked};
  save();
 };
 $("saveTheme").onclick=()=>{data.settings.defaultTheme=$("defaultTheme").value;save()};
 
 $("exportData").onclick=()=>{
  try{
   const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
   const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="research-profile-backup.json";
   document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),1500);
   toast("Backup exported");
  }catch(err){toast("Export failed")}
 };
 $("importData").onchange=e=>{
  const file=e.target.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=()=>{
   try{
    data=normalize(JSON.parse(reader.result));
    save();
    fillForm($("profileForm"),data.profile);renderLinkEditor();
    if(data.profile.photo){$("photoPreview").src=data.profile.photo;$("photoPreview").hidden=false}else $("photoPreview").hidden=true;
    resetPubForm();resetDegreeForm();resetCitationForm();
    $("settingsForm").elements.i10.checked=data.settings.i10;
    $("settingsForm").elements.i50.checked=data.settings.i50;
    $("settingsForm").elements.i100.checked=data.settings.i100;
    $("settingsForm").elements.yearChart.checked=data.settings.yearChart;
    $("settingsForm").elements.showVisitorCount.checked=data.settings.showVisitorCount;
    $("defaultTheme").value=data.settings.defaultTheme;
    toast("Backup restored");
   }catch(err){toast("This backup file could not be read")}
  };
  reader.readAsText(file);e.target.value="";
 };
 $("resetDemo").onclick=()=>{
  if(!confirm("Reset all cloud content? This will wipe your live website data."))return;
  data=blank();
  save();
  fillForm($("profileForm"),data.profile);renderLinkEditor();
  $("photoPreview").hidden=true;
  resetPubForm();resetDegreeForm();resetCitationForm();
  $("settingsForm").elements.i10.checked=data.settings.i10;
  $("settingsForm").elements.i50.checked=data.settings.i50;
  $("settingsForm").elements.i100.checked=data.settings.i100;
  $("settingsForm").elements.yearChart.checked=data.settings.yearChart;
  $("settingsForm").elements.showVisitorCount.checked=data.settings.showVisitorCount;
  $("defaultTheme").value=data.settings.defaultTheme;
 };
 document.addEventListener("click",e=>{
  const citHeader = e.target.closest(".citation-header");
  if(citHeader) {
      const body = citHeader.nextElementSibling;
      if(body) body.hidden = !body.hidden;
      return;
  }

  const addBtn = e.target.closest("[data-add-cite-btn]");
  if(addBtn) {
      const pubId = addBtn.dataset.addCiteBtn;
      const form = $("citationForm");
      const slot = addBtn.previousElementSibling; // The .form-slot div
      form.reset();
      form.elements.publicationId.value = pubId;
      form.elements.citeIndex.value = "";
      $("citationSubmitBtn").textContent = "Add citing paper";
      $("cancelCitation").classList.add("hidden");
      form.classList.remove("hidden");
      slot.appendChild(form);
      form.scrollIntoView({behavior:"smooth", block:"center"});
      return;
  }

  const ed=e.target.closest("[data-edit-degree]");
  if(ed){const deg=data.degrees.find(x=>x.id===ed.dataset.editDegree);if(!deg)return;
   fillForm($("degreeForm"),deg);updateDegreePdfLabel();
   $("degreeSubmitBtn").textContent="Update degree";$("cancelDegreeEdit").classList.remove("hidden");
   $("degreeForm").scrollIntoView({behavior:"smooth",block:"center"});return}
  const dp=e.target.closest("[data-del-degree]");
  if(dp){if(!confirm("Delete this degree?"))return;data.degrees=data.degrees.filter(x=>x.id!==dp.dataset.delDegree);save();return}
  
  const ec=e.target.closest("[data-edit-cite]");
  if(ec){
      const [id,i]=ec.dataset.editCite.split(":");
      const p=getPub(id);if(!p)return;
      const c=p.citingPapers[+i];if(!c)return;
      const f=$("citationForm");
      f.elements.publicationId.value=id;
      f.elements.title.value=c.title;
      f.elements.month.value=c.month||"";
      f.elements.year.value=c.year||"";
      f.elements.journal.value=c.journal||"";
      f.elements.url.value=c.url||"";
      f.elements.citeIndex.value=i;
      $("citationSubmitBtn").textContent="Update citing paper";
      $("cancelCitation").classList.remove("hidden");
      const card = ec.closest(".citation-card");
      const slot = card.querySelector(".form-slot");
      f.classList.remove("hidden");
      slot.appendChild(f);
      f.scrollIntoView({behavior:"smooth", block:"center"});
      return;
  }
   
  const ep=e.target.closest("[data-edit-pub]");
  if(ep){const p=getPub(ep.dataset.editPub);if(!p)return;
   fillForm($("publicationForm"),p);updatePubPdfLabel();
   $("publicationFormTitle").textContent="Edit publication";$("publicationForm").classList.remove("hidden");
   $("publicationForm").scrollIntoView({behavior:"smooth"});return}
  const dpub=e.target.closest("[data-del-pub]");
  if(dpub){if(!confirm("Delete this publication and its citing-paper records?"))return;data.publications=data.publications.filter(p=>p.id!==dpub.dataset.delPub);save();return}
  const dc=e.target.closest("[data-del-cite]");
  if(dc){const [id,i]=dc.dataset.delCite.split(":");const p=getPub(id);if(!p)return;p.citingPapers.splice(+i,1);save();return}
 });
}
function updateChipStates(){
 const all=document.querySelector('.filter-chip[data-filter="all"]');
 if(!all)return;
 const any=document.querySelectorAll('.filter-chip.active[data-filter]:not([data-filter="all"])').length>0;
 all.classList.toggle("active",!any);
}
$("searchInput")?.addEventListener("input",renderPublicationList);
$("sortSelect")?.addEventListener("change",renderPublicationList);
document.querySelectorAll(".filter-chip").forEach(chip=>{
 chip.addEventListener("click",()=>{
  if(chip.dataset.filter==="all")document.querySelectorAll(".filter-chip").forEach(c=>c.classList.remove("active"));
  else chip.classList.toggle("active");
  updateChipStates();renderPublicationList();
 });
});

// --- LOGIN LOGIC ---
if($("loginBtn")) {
    $("loginBtn").onclick = () => {
        const email = $("loginEmail").value;
        const pass = $("loginPassword").value;
        $("loginBtn").textContent = "Logging in...";
        $("loginError").style.display = "none";
        
        auth.signInWithEmailAndPassword(email, pass).catch(err => {
            $("loginError").textContent = err.message;
            $("loginError").style.display = "block";
            $("loginBtn").textContent = "Log In";
        });
    };
}
if($("logoutBtn")) {
    $("logoutBtn").onclick = (e) => {
        e.preventDefault();
        auth.signOut();
    };
}

// Auth State Listener
if($("authOverlay")) {
    auth.onAuthStateChanged(user => {
        if (user) {
            $("authOverlay").style.display = "none";
            $("adminContent").style.display = "block";
            initAdmin();
            initCloudData();
        } else {
            $("authOverlay").style.display = "flex";
            $("adminContent").style.display = "none";
        }
    });
} else {
    // Public Page
    countVisit();
    initCloudData();
    initTheme();
    updateChipStates();
    window.addEventListener('hashchange', checkHash);
}
})();
