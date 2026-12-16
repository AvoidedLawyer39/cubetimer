(() => {
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = "cubetimer-data-v1";
  const faces = ["R","L","U","D","F","B"];
  const suffixes = ["", "'", "2"];
  let data = loadData();
  let phase = "idle"; // idle, holding, inspection, running
  let holdStart = 0, solveStart = 0, inspectionStart = 0, raf = 0;
  let currentScramble = makeScramble();
  let lastInspectionPenalty = "";
  let inspectionWasActive = false;
  let spaceDown = false;

  function loadData(){
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.sessions) && saved.sessions.length) return saved;
    } catch(e) {}
    return {active:0, sessions:[{name:"Session 1", solves:[]}]};
  }
  function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
  function session(){ return data.sessions[data.active]; }
  function makeScramble(){
    const result=[]; let previousFace="";
    for(let i=0;i<20;i++){
      let face;
      do { face=faces[Math.floor(Math.random()*faces.length)]; } while(face===previousFace);
      previousFace=face;
      result.push(face+suffixes[Math.floor(Math.random()*suffixes.length)]);
    }
    return result.join(" ");
  }
  function showScramble(){ $("scramble").textContent=currentScramble; }
  function format(ms){
    if(ms==null || !Number.isFinite(ms)) return "—";
    const total=Math.max(0,ms);
    const minutes=Math.floor(total/60000);
    const seconds=(total%60000)/1000;
    return minutes ? `${minutes}:${seconds.toFixed(2).padStart(5,"0")}` : seconds.toFixed(2);
  }
  function effective(s){ return s.penalty==="DNF" ? Infinity : s.ms+(s.penalty==="+2"?2000:0); }
  function displaySolve(s){ return s.penalty==="DNF" ? "DNF" : format(s.ms+(s.penalty==="+2"?2000:0))+(s.penalty==="+2"?"⁺":""); }
  function average(list,n){
    if(list.length<n) return null;
    const chunk=list.slice(-n).map(effective).sort((a,b)=>a-b);
    if(chunk.includes(Infinity)) return "DNF";
    const trimmed= n>=5 ? chunk.slice(1,-1) : chunk;
    return trimmed.reduce((a,b)=>a+b,0)/trimmed.length;
  }
  function statValue(v){return v==="DNF"?"DNF":format(v);}
  function renderStats(){
    const solves=session().solves;
    const valid=solves.filter(s=>s.penalty!=="DNF").map(effective);
    $("bestStat").textContent=valid.length?format(Math.min(...valid)):"—";
    $("meanStat").textContent=solves.length?statValue(solves.some(s=>s.penalty==="DNF")?"DNF":solves.reduce((a,s)=>a+effective(s),0)/solves.length):"—";
    $("ao5Stat").textContent=statValue(average(solves,5));
    $("ao12Stat").textContent=statValue(average(solves,12));
  }
  function renderSessions(){
    const select=$("sessionSelect"); select.innerHTML="";
    data.sessions.forEach((s,i)=>{const o=document.createElement("option");o.value=i;o.textContent=s.name;select.append(o);});
    select.value=data.active;
  }
  function renderHistory(){
    const solves=session().solves, body=$("solveRows"); body.innerHTML="";
    if(!solves.length){body.innerHTML='<tr><td colspan="6" class="empty-row">No solves yet. Start the timer!</td></tr>';}
    [...solves].reverse().forEach((s,revIndex)=>{
      const index=solves.length-revIndex;
      const tr=document.createElement("tr");
      const ao5=average(solves.slice(0,index),5), ao12=average(solves.slice(0,index),12);
      const vals=[index,displaySolve(s),statValue(ao5),statValue(ao12),s.scramble,"×"];
      vals.forEach((v,i)=>{
        const td=document.createElement("td");
        if(i===4){td.className="scramble-cell";td.title=s.scramble;td.textContent=v;}
        else if(i===5){const b=document.createElement("button");b.className="row-action";b.textContent="×";b.title="Delete solve";b.addEventListener("click",()=>{if(confirm("Delete this solve?")){solves.splice(index-1,1);save();render();}});td.append(b);}
        else {td.textContent=v;if(i===1&&s.penalty)td.className="penalty";}
        tr.append(td);
      });
      body.append(tr);
    });
    drawChart(solves);
  }
  function drawChart(solves){
    const canvas=$("chart"), ctx=canvas.getContext("2d"), rect=canvas.getBoundingClientRect(), dpr=window.devicePixelRatio||1;
    canvas.width=Math.max(1,rect.width*dpr);canvas.height=Math.max(1,rect.height*dpr);ctx.scale(dpr,dpr);
    const w=rect.width,h=rect.height;ctx.clearRect(0,0,w,h);
    const values=solves.map(s=>s.penalty==="DNF"?null:effective(s)/1000);
    $("chartEmpty").style.display=values.some(v=>v!==null)?"none":"grid";
    const valid=values.filter(v=>v!==null);if(!valid.length)return;
    const min=Math.max(0,Math.min(...valid)-5),max=Math.max(...valid)+5;
    const left=34,right=12,top=12,bottom=25,pw=w-left-right,ph=h-top-bottom;
    ctx.font="10px Inter, sans-serif";ctx.fillStyle="#a0a5ae";ctx.strokeStyle="#edf0f4";ctx.lineWidth=1;
    for(let i=0;i<4;i++){const y=top+i*ph/3;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w-right,y);ctx.stroke();ctx.fillText((max-(max-min)*i/3).toFixed(0)+"s",2,y+3);}
    const x=i=>left+(solves.length<=1?pw/2:i*pw/(solves.length-1));
    const y=v=>top+(max-v)*ph/(max-min||1);
    ctx.strokeStyle="#3867e8";ctx.lineWidth=2;ctx.beginPath();let started=false;
    values.forEach((v,i)=>{if(v===null){started=false;return;}if(!started){ctx.moveTo(x(i),y(v));started=true;}else ctx.lineTo(x(i),y(v));});ctx.stroke();
    values.forEach((v,i)=>{if(v===null)return;ctx.fillStyle="#3867e8";ctx.beginPath();ctx.arc(x(i),y(v),3,0,Math.PI*2);ctx.fill();});
    ctx.fillStyle="#a0a5ae";ctx.fillText("Solve number",Math.max(left,w/2-28),h-4);
  }
  function render(){renderSessions();renderStats();renderHistory();}
  function setTimerText(text,cls=""){ $("timer").textContent=text;$("timer").className="timer "+cls; }
  function tick(){
    if(phase==="running") setTimerText(format(performance.now()-solveStart));
    else if(phase==="inspection"){
      const sec=(performance.now()-inspectionStart)/1000;
      if(sec<15){setTimerText((15-sec).toFixed(0), "inspection");}
      else if(sec<17){setTimerText("+2", "inspection");}
      else {setTimerText("DNF","inspection");}
    }
    raf=requestAnimationFrame(tick);
  }
  function startInspection(){
    phase="inspection";inspectionStart=performance.now();lastInspectionPenalty="";
    $("timerHint").textContent="INSPECTION · SPACE TO START";
  }
  function readyHold(){
    if(phase!=="idle" && phase!=="inspection")return;
    inspectionWasActive = phase==="inspection";
    phase="holding";holdStart=performance.now();setTimerText("0.00","ready");
    $("timerHint").textContent="READY…";
  }
  function releaseHold(){
    if(phase!=="holding")return;
    const held=performance.now()-holdStart;
    if(held>=450){startSolve();}
    else {phase="idle";setTimerText("0.00");$("timerHint").textContent="HOLD SPACE TO READY · RELEASE TO START";}
  }
  function startSolve(){
    const inspectionElapsed=inspectionWasActive?(performance.now()-inspectionStart)/1000:0;
    inspectionWasActive=false;
    lastInspectionPenalty=inspectionElapsed>=17?"DNF":inspectionElapsed>=15?"+2":"";
    phase="running";solveStart=performance.now();$("timerHint").textContent="SPACE TO STOP";
    setTimerText("0.00");
  }
  function stopSolve(){
    if(phase!=="running")return;
    const ms=Math.round(performance.now()-solveStart);
    const solve={ms,penalty:lastInspectionPenalty,scramble:currentScramble,date:new Date().toISOString()};
    session().solves.push(solve);save();
    phase="idle";cancelAnimationFrame(raf);setTimerText(displaySolve(solve));
    $("timerHint").textContent="SOLVE SAVED · SPACE TO START AGAIN";
    $("message").textContent=solve.penalty==="DNF"?"Inspection exceeded 17 seconds · DNF":solve.penalty==="+2"?"Inspection exceeded 15 seconds · +2 penalty":"Solve saved!";
    render();currentScramble=makeScramble();showScramble();
    if($("inspectionToggle").checked) startInspection();
    setTimeout(()=>{$("message").textContent="";},3500);
  }
  function resetTimer(){
    if(phase==="running")return;
    phase="idle";setTimerText("0.00");$("timerHint").textContent="HOLD SPACE TO READY · RELEASE TO START";
  }
  function keyDown(e){
    if(e.code!=="Space"||e.repeat||e.target.matches("input,select,textarea,button"))return;
    e.preventDefault();if(spaceDown)return;spaceDown=true;
    if(phase==="running"){stopSolve();return;}
    if(phase==="idle"||phase==="inspection")readyHold();
  }
  function keyUp(e){
    if(e.code!=="Space")return;e.preventDefault();spaceDown=false;
    if(phase==="holding")releaseHold();
  }
  function touchAction(){
    if(phase==="running"){stopSolve();return;}
    if(phase==="holding"){releaseHold();return;}
    if(phase==="idle"||phase==="inspection"){startSolve();}
  }
  function updateTouch(){ $("touchTimerBtn").textContent=phase==="running"?"STOP":phase==="inspection"?"START SOLVE":"TAP TO START"; }
  $("touchTimerBtn").addEventListener("click",()=>{touchAction();updateTouch();});
  window.addEventListener("keydown",keyDown);window.addEventListener("keyup",keyUp);
  window.addEventListener("blur",()=>{if(phase==="holding"){phase="idle";resetTimer();}spaceDown=false;});
  $("newScrambleBtn").addEventListener("click",()=>{if(phase==="running")return;currentScramble=makeScramble();showScramble();});
  $("inspectionToggle").addEventListener("change",e=>{if(e.target.checked){if(phase==="idle")startInspection();}else if(phase==="inspection"){phase="idle";resetTimer();}});
  $("sessionSelect").addEventListener("change",e=>{data.active=Number(e.target.value);save();render();resetTimer();});
  $("newSessionBtn").addEventListener("click",()=>{const name=prompt("Name your new session:",`Session ${data.sessions.length+1}`);if(!name||!name.trim())return;data.sessions.push({name:name.trim(),solves:[]});data.active=data.sessions.length-1;save();render();resetTimer();});
  $("renameSessionBtn").addEventListener("click",()=>{const name=prompt("Rename this session:",session().name);if(!name||!name.trim())return;session().name=name.trim();save();renderSessions();});
  $("deleteSessionBtn").addEventListener("click",()=>{if(data.sessions.length===1){alert("You need to keep at least one session.");return;}if(!confirm(`Delete "${session().name}" and all its solves?`))return;data.sessions.splice(data.active,1);data.active=Math.max(0,data.active-1);save();render();resetTimer();});
  $("clearBtn").addEventListener("click",()=>{if(!session().solves.length)return;if(!confirm("Clear every solve in this session?"))return;session().solves=[];save();render();});
  $("exportBtn").addEventListener("click",()=>{
    const rows=[["number","time_ms","penalty","scramble","date"],...session().solves.map((s,i)=>[i+1,s.ms,s.penalty,s.scramble,s.date])];
    const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\n");
    const blob=new Blob([csv],{type:"text/csv"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="cube-timer-solves.csv";a.click();URL.revokeObjectURL(url);
  });
  window.addEventListener("resize",()=>drawChart(session().solves));
  showScramble();render();if($("inspectionToggle").checked)startInspection();else resetTimer();
  raf=requestAnimationFrame(tick);
  // Keep the touch button label in sync with timer phase.
  setInterval(updateTouch,200);
})();