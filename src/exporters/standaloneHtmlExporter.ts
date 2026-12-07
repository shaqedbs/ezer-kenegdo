import type {
  EscapeRoomData,
  MaterialDocument,
  QuizData,
} from '../types/material';
import { escapeHtml } from '../utils/safeHtml';

export function exportStandaloneInteractiveHtml(doc: MaterialDocument): Blob {
  if (
    doc.payload.type === 'escape_room_digital' ||
    doc.payload.type === 'escape_room_print'
  ) {
    return buildEscapeRoomHtml(doc, doc.payload);
  }
  if (doc.payload.type === 'quiz') {
    return buildQuizHtml(doc, doc.payload);
  }
  throw new Error('ייצוא HTML אינטראקטיבי זמין לחידונים ולחדרי בריחה.');
}

function buildQuizHtml(doc: MaterialDocument, data: QuizData): Blob {
  const safeJson = JSON.stringify({
    title: doc.title,
    subtitle: doc.subtitle,
    questions: data.questions,
    bonus: data.bonusTieBreaker,
  }).replace(/<\/script/gi, '<\\/script');

  const html = `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(doc.title)}</title>
<script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js"></script>
<style>
  body { font-family: 'Assistant', 'Heebo', Arial, sans-serif; margin: 0; background: linear-gradient(155deg, #14294b 0%, #09162d 100%); color: #f8fafc; min-height: 100vh; display: flex; flex-direction: column; align-items: center; padding: 24px 16px; }
  .wrap { max-width: 820px; width: 100%; }
  .card { background: #ffffff; color: #0f172a; border-radius: 20px; padding: 26px; box-shadow: 0 20px 44px rgba(0,0,0,0.38); }
  .header { text-align: center; margin-bottom: 18px; }
  .header h1 { margin: 0 0 6px; font-size: 1.8rem; color: #fef3c7; }
  .teams { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-bottom: 16px; }
  .team { background: rgba(255,255,255,0.1); border: 2px solid rgba(255,255,255,0.2); border-radius: 14px; padding: 10px; text-align: center; cursor: pointer; }
  .team.active { border-color: #f59e0b; background: rgba(245,158,11,0.2); }
  .opts { display: grid; gap: 10px; margin-top: 16px; }
  button.opt { text-align: right; padding: 14px 16px; border-radius: 12px; border: 2px solid #cbd5e1; background: #f8fafc; font-size: 1.08rem; font-weight: 600; cursor: pointer; }
  button.opt:hover { border-color: #14294b; background: #eef4ff; }
  button.opt.correct { background: #dcfce7; border-color: #15803d; color: #14532d; }
  button.opt.wrong { background: #fee2e2; border-color: #b91c1c; color: #7f1d1d; }
  .btn { background: #b8862d; color: #fff; border: none; border-radius: 12px; padding: 12px 22px; font-size: 1rem; font-weight: 700; cursor: pointer; margin-top: 16px; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <h1>${escapeHtml(doc.title)}</h1>
      <div>${escapeHtml(doc.subtitle)}</div>
    </div>
    <div class="teams" id="teams"></div>
    <div class="card" id="stage"></div>
  </div>
  <script>
    const DATA = ${safeJson};
    const LETTERS = ['א','ב','ג','ד'];
    function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
    let idx = 0, activeTeam = 0, answered = false;
    const teams = [{name:'קבוצה א׳',score:0},{name:'קבוצה ב׳',score:0}];
    function renderTeams(){
      document.getElementById('teams').innerHTML = teams.map((t,i)=>
        '<div class="team '+(i===activeTeam?'active':'')+'" onclick="activeTeam='+i+';renderTeams()"><div>'+esc(t.name)+'</div><strong style="font-size:1.5rem">'+t.score+'</strong></div>'
      ).join('');
    }
    function renderQ(){
      answered = false;
      const stage = document.getElementById('stage');
      if(idx >= DATA.questions.length){
        if(window.confetti) confetti({particleCount:120,spread:80});
        stage.innerHTML = '<h2>כל הכבוד! החידון הסתיים</h2><p>'+teams.map(t=>esc(t.name)+': '+t.score+' נקודות').join(' | ')+'</p><button class="btn" onclick="idx=0;teams.forEach(t=>t.score=0);renderTeams();renderQ()">שחקו שוב</button>';
        return;
      }
      const q = DATA.questions[idx];
      stage.innerHTML = '<div style="color:#64748b;font-weight:700">שאלה '+(idx+1)+' מתוך '+DATA.questions.length+'</div>' +
        '<h2 style="margin:8px 0 0">' + esc(q.question) + '</h2>' +
        '<div class="opts">' + q.options.map((o,oi)=>'<button class="opt" onclick="pick('+oi+',this)"><strong>'+LETTERS[oi]+'.</strong> '+esc(o)+'</button>').join('') + '</div>' +
        '<div id="fb" style="margin-top:14px;font-weight:700"></div>' +
        '<button class="btn" id="nextBtn" style="display:none" onclick="idx++;activeTeam=(activeTeam+1)%teams.length;renderTeams();renderQ()">לשאלה הבאה</button>';
    }
    window.pick = function(oi, btn){
      if(answered) return;
      answered = true;
      const q = DATA.questions[idx];
      const btns = document.querySelectorAll('button.opt');
      btns[q.correctIndex].classList.add('correct');
      if(oi === q.correctIndex){
        teams[activeTeam].score += 10;
        if(window.confetti) confetti({particleCount:45,spread:60});
        document.getElementById('fb').textContent = 'כל הכבוד! +10 נקודות ל' + teams[activeTeam].name;
      } else {
        btn.classList.add('wrong');
        document.getElementById('fb').textContent = 'לא מדויק — התשובה הנכונה מסומנת בירוק.';
      }
      renderTeams();
      document.getElementById('nextBtn').style.display = 'inline-block';
    };
    renderTeams(); renderQ();
  </script>
</body>
</html>`;
  return new Blob([html], { type: 'text/html;charset=utf-8' });
}

function buildEscapeRoomHtml(doc: MaterialDocument, data: EscapeRoomData): Blob {
  const safeJson = JSON.stringify({
    title: doc.title,
    missionTitle: data.missionTitle,
    backstory: data.backstory,
    finalVaultCode: data.finalVaultCode,
    victoryMessage: data.victoryMessage,
    stations: data.stations,
  }).replace(/<\/script/gi, '<\\/script');

  const html = `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(doc.title)}</title>
<script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js"></script>
<style>
  body { font-family: 'Assistant', 'Heebo', Arial, sans-serif; margin: 0; background: radial-gradient(circle at top, #102a5c 0%, #071229 100%); color: #f8fafc; min-height: 100vh; display: flex; justify-content: center; padding: 24px 16px; }
  .wrap { max-width: 780px; width: 100%; }
  .card { background: linear-gradient(165deg, #ffffff 0%, #eef5ff 100%); color: #0f172a; border: 2px solid #93c5fd; border-radius: 20px; padding: 26px; box-shadow: 0 18px 42px rgba(0,0,0,0.45); }
  .gold-btn { background: linear-gradient(135deg, #f59e0b 0%, #b45309 100%); color: #fff; border: none; border-radius: 12px; padding: 12px 22px; font-weight: 700; font-size: 1rem; cursor: pointer; }
  .opt { display: block; width: 100%; text-align: right; margin: 8px 0; padding: 12px 16px; border-radius: 12px; border: 2px solid #cbd5e1; background: #fff; font-weight: 600; font-size: 1rem; cursor: pointer; }
  .opt:hover { border-color: #14294b; background: #eff6ff; }
  .input { width: 100%; padding: 12px; border-radius: 10px; border: 2px solid #94a3b8; font-size: 1.1rem; margin-top: 10px; }
</style>
</head>
<body>
  <div class="wrap">
    <div style="text-align:center;margin-bottom:18px">
      <h1 style="margin:0 0 6px;color:#fcd34d">${escapeHtml(doc.title)}</h1>
      <div>${escapeHtml(data.missionTitle)}</div>
    </div>
    <div class="card" id="app"></div>
  </div>
  <script>
    const DATA = ${safeJson};
    function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
    let step = -1;
    function render(){
      const app = document.getElementById('app');
      if(step === -1){
        app.innerHTML = '<h2>סיפור המסגרת</h2><p style="font-size:1.1rem;line-height:1.7">'+esc(DATA.backstory)+'</p><button class="gold-btn" onclick="step=0;render()">התחילו את המסע!</button>';
        return;
      }
      if(step >= DATA.stations.length){
        if(window.confetti) confetti({particleCount:140,spread:90});
        app.innerHTML = '<h2>'+esc(DATA.victoryMessage)+'</h2><p>קוד הכספת שנאסף: <strong style="font-size:1.5rem">'+esc(DATA.finalVaultCode)+'</strong></p><button class="gold-btn" onclick="step=-1;render()">הפעלה מחדש</button>';
        return;
      }
      const st = DATA.stations[step];
      let inputHtml = '';
      if(st.options && st.options.length){
        inputHtml = st.options.map((o, idx) => '<button class="opt" onclick="checkOption('+idx+')">'+esc(o)+'</button>').join('');
      } else {
        inputHtml = '<input class="input" id="ansIn" placeholder="הקלידו את הפתרון..." /><br/><br/><button class="gold-btn" onclick="checkAns(document.getElementById(\'ansIn\').value)">פתיחת מנעול</button>';
      }
      app.innerHTML = '<div style="font-weight:700;color:#b45309">תחנה '+(step+1)+' מתוך '+DATA.stations.length+'</div>' +
        '<h2>'+esc(st.title)+'</h2><p>'+esc(st.storyIntro)+'</p><p style="font-weight:700;font-size:1.15rem">'+esc(st.question)+'</p>' +
        inputHtml +
        '<div style="margin-top:12px"><button onclick="alert(\'רמז: \'+DATA.stations[step].hint1)" style="background:none;border:none;color:#1d4ed8;cursor:pointer;font-weight:700">רמז מהיר</button></div>' +
        '<div id="msg" style="margin-top:10px;font-weight:700"></div>';
    }
    window.checkOption = function(idx){
      const st = DATA.stations[step];
      checkAns((st.options && st.options[idx]) || '');
    };
    window.checkAns = function(val){
      const st = DATA.stations[step];
      if((val||'').trim() === st.correctAnswer.trim()){
        if(window.confetti) confetti({particleCount:50,spread:65});
        document.getElementById('msg').style.color = '#15803d';
        document.getElementById('msg').innerHTML = 'מנעול נפתח! ספרה/קוד: <strong>'+esc(st.codeDigitOrWord)+'</strong><br/><button class="gold-btn" style="margin-top:10px" onclick="step++;render()">לתחנה הבאה</button>';
      } else {
        document.getElementById('msg').style.color = '#b91c1c';
        document.getElementById('msg').textContent = 'עדיין לא מדויק — בדקו שוב או היעזרו ברמז.';
      }
    };
    render();
  </script>
</body>
</html>`;
  return new Blob([html], { type: 'text/html;charset=utf-8' });
}
