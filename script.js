
const $ = id => document.getElementById(id);

const KEY = "my-cube-timer-v2";

let data = loadData();
let scramble = makeScramble();

let phase = "idle";
let holdAt = 0;
let inspectionAt = 0;
let solveAt = 0;
let inspectionElapsed = 0;
let spaceDown = false;

let cfop = {
  running: false,
  start: 0,
  last: 0,
  step: 0,
  splits: [],
  scramble: ""
};

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.sessions?.length) return saved;
  } catch(e) {}

  return {
    active: 0,
    inspection: true,
    sessions: [{
      name: "Session 1",
      solves: [],
      cfopSolves: []
    }]
  };
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
}

function session() {
  return data.sessions[data.active];
}

function makeScramble() {
  const faces = ["R","L","U","D","F","B"];
  const suffix = ["", "'", "2"];
  const axis = {
    R:"x", L:"x", U:"y",
    D:"y", F:"z", B:"z"
  };

  let result = [];
  let lastAxis = "";

  while (result.length < 20) {
    const face = faces[Math.floor(Math.random()*6)];

    if (axis[face] === lastAxis) continue;

    lastAxis = axis[face];

    result.push(
      face + suffix[Math.floor(Math.random()*3)]
    );
  }

  return result.join(" ");
}

function showScramble() {
  $("scramble").textContent = scramble;
  $("cfopScramble").textContent = scramble;
  drawCube(scramble);
}

function fmt(ms) {
  if (ms == null || !Number.isFinite(ms)) return "—";

  const s = ms / 1000;
  const m = Math.floor(s / 60);

  return m
    ? `${m}:${(s%60).toFixed(2).padStart(5,"0")}`
    : s.toFixed(2);
}

function effective(s) {
  if (s.penalty === "DNF") return Infinity;

  return s.ms + (s.penalty === "+2" ? 2000 : 0);
}

function shown(s) {
  if (s.penalty === "DNF") return "DNF";

  return fmt(effective(s)) +
    (s.penalty === "+2" ? " +2" : "");
}

function average(list, n) {
  if (list.length < n) return null;

  let values = list.slice(-n)
    .map(effective)
    .sort((a,b) => a-b);

  if (values.includes(Infinity)) return "DNF";

  if (n >= 5) values = values.slice(1,-1);

  return values.reduce((a,b) => a+b,0) / values.length;
}

function renderSessions() {
  const select = $("sessionSelect");
  select.innerHTML = "";

  data.sessions.forEach((s,i) => {
    const option = document.createElement("option");
    option.value = i;
    option.textContent = s.name;
    select.append(option);
  });

  select.value = data.active;
}

function renderStats() {
  const solves = session().solves;

  const valid = solves
    .filter(s => s.penalty !== "DNF")
    .map(effective);

  $("bestStat").textContent =
    valid.length ? fmt(Math.min(...valid)) : "—";

  $("meanStat").textContent =
    solves.length
      ? solves.some(s => s.penalty === "DNF")
        ? "DNF"
        : fmt(solves.reduce((a,s) => a+effective(s),0)/solves.length)
      : "—";

  $("ao3Stat").textContent = statFmt(average(solves,3));
  $("ao5Stat").textContent = statFmt(average(solves,5));
  $("ao12Stat").textContent = statFmt(average(solves,12));
}

function statFmt(value) {
  return value === "DNF" ? "DNF" : fmt(value);
}

function renderTables() {
  const solves = session().solves;
  const body = $("solveRows");

  body.innerHTML = "";

  if (!solves.length) {
    body.innerHTML =
      '<tr><td colspan="6">No solves yet.</td></tr>';
  }

  [...solves].reverse().forEach((s,r) => {
    const index = solves.length-r;
    const tr = document.createElement("tr");

    const values = [
      index,
      shown(s),
      statFmt(average(solves.slice(0,index),5)),
      statFmt(average(solves.slice(0,index),12)),
      s.scramble
    ];

    values.forEach((v,i) => {
      const td = document.createElement("td");
      td.textContent = v;

      if (i === 4) td.className = "scramble-cell";

      tr.append(td);
    });

    const td = document.createElement("td");
    const button = document.createElement("button");

    button.textContent = "×";

    button.onclick = () => {
      solves.splice(index-1,1);
      save();
      render();
    };

    td.append(button);
    tr.append(td);
    body.append(tr);
  });

  const cfopBody = $("cfopRows");
  cfopBody.innerHTML = "";

  session().cfopSolves.forEach((s,i) => {
    const tr = document.createElement("tr");

    [
      i+1,
      fmt(s.total),
      ...s.splits.map(fmt)
    ].forEach(v => {
      const td = document.createElement("td");
      td.textContent = v;
      tr.append(td);
    });

    cfopBody.append(tr);
  });

  if (!session().cfopSolves.length) {
    cfopBody.innerHTML =
      '<tr><td colspan="6">No CFOP solves yet.</td></tr>';
  }

  drawGraph(solves);
}

function render() {
  renderSessions();
  renderStats();
  renderTables();
  $("inspectionToggle").checked = !!data.inspection;
}

function drawGraph(solves) {
  const canvas = $("chart");
  const ctx = canvas.getContext("2d");

  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  canvas.width = rect.width*dpr;
  canvas.height = rect.height*dpr;

  ctx.setTransform(dpr,0,0,dpr,0,0);

  const values = solves.map(s =>
    s.penalty === "DNF" ? null : effective(s)/1000
  );

  const valid = values.filter(v => v !== null);

  $("chartEmpty").style.display =
    valid.length ? "none" : "grid";

  if (!valid.length) return;

  const min = Math.max(0,Math.min(...valid)-4);
  const max = Math.max(...valid)+4;

  const w = rect.width;
  const h = rect.height;

  const left = 35;
  const top = 12;
  const bottom = 22;
  const pw = w-left-10;
  const ph = h-top-bottom;

  ctx.font = "10px Arial";
  ctx.fillStyle = "#888";
  ctx.strokeStyle = "#ddd";

  for (let i=0;i<4;i++) {
    const y = top+i*ph/3;

    ctx.beginPath();
    ctx.moveTo(left,y);
    ctx.lineTo(w-10,y);
    ctx.stroke();

    ctx.fillText(
      (max-(max-min)*i/3).toFixed(0)+"s",
      2,y+3
    );
  }

  const x = i =>
    left+(values.length<2 ? pw/2 : i*pw/(values.length-1));

  const y = v =>
    top+(max-v)*ph/(max-min || 1);

  ctx.strokeStyle = "#2864d7";
  ctx.lineWidth = 2;
  ctx.beginPath();

  let started = false;

  values.forEach((v,i) => {
    if (v === null) {
      started = false;
      return;
    }

    if (!started) {
      ctx.moveTo(x(i),y(v));
      started = true;
    } else {
      ctx.lineTo(x(i),y(v));
    }
  });

  ctx.stroke();

  values.forEach((v,i) => {
    if (v === null) return;

    ctx.beginPath();
    ctx.arc(x(i),y(v),3,0,Math.PI*2);
    ctx.fillStyle = "#2864d7";
    ctx.fill();
  });
}

/* PAGE DROPDOWN */

$("pageSelect").onchange = e => {
  document.querySelectorAll(".page")
    .forEach(p => p.classList.remove("active"));

  $(e.target.value+"Page").classList.add("active");
};

/* NORMAL TIMER */

function timerText(text,cls="") {
  $("timer").textContent = text;
  $("timer").className = "timer "+cls;
}

function beginInspection() {
  phase = "inspection";
  inspectionAt = performance.now();
  $("timerHint").textContent = "INSPECTION · HOLD SPACE TO START";
}

function beginSolve() {
  solveAt = performance.now();
  phase = "running";
  $("timerHint").textContent = "SPACE TO STOP";
  timerText("0.00");
}

function startNormal() {
  if (phase === "running") return;

  if (phase === "inspection") {
    inspectionElapsed =
      (performance.now()-inspectionAt)/1000;
  } else {
    inspectionElapsed = 0;
  }

  beginSolve();
}

function finishNormal() {
  if (phase !== "running") return;

  const ms = Math.round(performance.now()-solveAt);

  const penalty =
    inspectionElapsed >= 17 ? "DNF" :
    inspectionElapsed >= 15 ? "+2" : "";

  session().solves.push({
    ms,
    penalty,
    scramble,
    date: new Date().toISOString()
  });

  save();

  phase = "idle";

  timerText(
    penalty === "DNF"
      ? "DNF"
      : fmt(ms+(penalty === "+2" ? 2000 : 0))
  );

  $("timerHint").textContent = "SAVED · SPACE FOR NEXT SOLVE";

  $("message").textContent =
    penalty === "DNF" ? "inspection DNF" :
    penalty === "+2" ? "inspection +2" :
    "solve saved";

  scramble = makeScramble();
  showScramble();
  render();

  if (data.inspection) beginInspection();
}

function resetTimer() {
  if (phase === "running") return;

  phase = "idle";
  timerText("0.00");
  $("timerHint").textContent = "HOLD SPACE, THEN RELEASE TO START";
}

window.addEventListener("keydown",e => {
  if (e.code !== "Space" || e.repeat) return;
  if (e.target.matches("input,select,button")) return;

  e.preventDefault();
  if (spaceDown) return;

  spaceDown = true;

  if ($("cfopPage").classList.contains("active")) {
    cfopPress();
    return;
  }

  if (phase === "running") {
    finishNormal();
  } else {
    startNormal();
  }
});

window.addEventListener("keyup",e => {
  if (e.code === "Space") spaceDown = false;
});

$("touchTimerBtn").onclick = () => {
  if (phase === "running") finishNormal();
  else startNormal();
};

$("newScrambleBtn").onclick = () => {
  scramble = makeScramble();
  showScramble();
};

/* INSPECTION SETTING */

$("inspectionToggle").onchange = e => {
  data.inspection = e.target.checked;
  save();

  if (data.inspection && phase === "idle") {
    beginInspection();
  } else if (!data.inspection && phase === "inspection") {
    resetTimer();
  }
};

/* CFOP TIMER */

function cfopReset() {
  cfop = {
    running:false,
    start:0,
    last:0,
    step:0,
    splits:[],
    scramble:""
  };

  $("cfopTimer").textContent = "0.00";
  $("cfopHint").textContent = "SPACE TO START";

  [
    "splitCross",
    "splitF2L",
    "splitOLL",
    "splitPLL"
  ].forEach(id => $(id).textContent = "—");
}

function cfopPress() {
  if (!cfop.running) {
    cfop.running = true;
    cfop.start = performance.now();
    cfop.last = cfop.start;
    cfop.step = 0;
    cfop.splits = [];
    cfop.scramble = scramble;

    $("cfopHint").textContent =
      "PRESS SPACE AFTER EACH STEP";

    return;
  }

  const now = performance.now();
  const split = Math.round(now-cfop.last);

  cfop.splits.push(split);
  cfop.last = now;
  cfop.step++;

  const ids = [
    "splitCross",
    "splitF2L",
    "splitOLL",
    "splitPLL"
  ];

  $(ids[cfop.step-1]).textContent = fmt(split);

  if (cfop.step === 4) {
    const total = Math.round(now-cfop.start);

    cfop.running = false;

    session().cfopSolves.push({
      total,
      splits: cfop.splits.slice(),
      scramble: cfop.scramble
    });

    save();

    $("cfopTimer").textContent = fmt(total);
    $("cfopHint").textContent = "CFOP SOLVE SAVED";

    $("cfopMessage").textContent =
      "Total: "+fmt(total)+
      " | Cross: "+fmt(cfop.splits[0])+
      " | F2L: "+fmt(cfop.splits[1])+
      " | OLL: "+fmt(cfop.splits[2])+
      " | PLL: "+fmt(cfop.splits[3]);

    renderTables();

    scramble = makeScramble();
    showScramble();
  }
}

$("cfopTouchBtn").onclick = cfopPress;

$("cfopNewScramble").onclick = () => {
  if (!cfop.running) {
    scramble = makeScramble();
    showScramble();
  }
};

/* SESSIONS */

$("sessionSelect").onchange = e => {
  data.active = Number(e.target.value);
  save();
  render();
};

$("newSessionBtn").onclick = () => {
  const name = prompt("Session name:");

  if (!name) return;

  data.sessions.push({
    name,
    solves:[],
    cfopSolves:[]
  });

  data.active = data.sessions.length-1;
  save();
  render();
};

$("renameSessionBtn").onclick = () => {
  const name = prompt("New session name:",session().name);

  if (!name) return;

  session().name = name;
  save();
  render();
};

$("deleteSessionBtn").onclick = () => {
  if (data.sessions.length === 1) {
    alert("You need at least one session.");
    return;
  }

  if (!confirm("Delete this session?")) return;

  data.sessions.splice(data.active,1);
  data.active = Math.max(0,data.active-1);

  save();
  render();
};

$("clearBtn").onclick = () => {
  if (!confirm("Clear all solves?")) return;

  session().solves = [];
  save();
  render();
};

$("exportBtn").onclick = () => {
  const rows = [
    ["number","time_ms","penalty","scramble"],
    ...session().solves.map((s,i) =>
      [i+1,s.ms,s.penalty,s.scramble]
    )
  ];

  const csv = rows.map(r =>
    r.map(v => '"'+String(v??"").replaceAll('"','""')+'"').join(",")
  ).join("\n");

  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([csv],{type:"text/csv"})
  );

  a.href = url;
  a.download = "cube-solves.csv";
  a.click();
  URL.revokeObjectURL(url);
};

/* DISPLAY TIMER */

function update() {
  if (phase === "running") {
    timerText(fmt(performance.now()-solveAt));
  }

  if (phase === "inspection") {
    const seconds =
      (performance.now()-inspectionAt)/1000;

    timerText(
      seconds < 15 ? Math.ceil(15-seconds) :
      seconds < 17 ? "+2" : "DNF",
      "inspection"
    );
  }

  if (cfop.running) {
    $("cfopTimer").textContent =
      fmt(performance.now()-cfop.start);
  }

  requestAnimationFrame(update);
}

/* SIMPLE SCRAMBLED CUBE DIAGRAM */

const colors = {
  U:"#fff", D:"#ffd500",
  F:"#009b48", B:"#0051ba",
  R:"#c62828", L:"#ff7900"
};

function rotate(v,axis,n) {
  let [x,y,z] = v;

  for(let i=0;i<n;i++) {
    if(axis==="x") [y,z]=[-z,y];
    if(axis==="y") [x,z]=[z,-x];
    if(axis==="z") [x,y]=[-y,x];
  }

  return [x,y,z];
}

function cubeState(sequence) {
  const stickers = [];

  for(const f of ["U","D","F","B","R","L"]) {
    for(let row=0;row<3;row++) {
      for(let col=0;col<3;col++) {
        let p,n;

        if(f==="F"){p=[col-1,1-row,1];n=[0,0,1];}
        if(f==="B"){p=[1-col,1-row,-1];n=[0,0,-1];}
        if(f==="U"){p=[col-1,1,row-1];n=[0,1,0];}
        if(f==="D"){p=[col-1,-1,1-row];n=[0,-1,0];}
        if(f==="R"){p=[1,1-row,1-col];n=[1,0,0];}
        if(f==="L"){p=[-1,1-row,col-1];n=[-1,0,0];}

        stickers.push({p,n,color:f});
      }
    }
  }

  sequence.split(" ").forEach(move => {
    const face=move[0];
    const axis={R:"x",L:"x",U:"y",D:"y",F:"z",B:"z"}[face];
    const sign={R:1,L:-1,U:1,D:-1,F:1,B:-1}[face];

    let turns=move.endsWith("2")?2:1;
    let direction=move.includes("'")?-1:1;
    let amount=((-sign*direction)%4+4)%4;

    if(turns===2) amount=2;

    stickers.forEach(s => {
      if(s.p[["x","y","z"].indexOf(axis)]===sign) {
        s.p=rotate(s.p,axis,amount);
        s.n=rotate(s.n,axis,amount);
      }
    });
  });

  return new Map(
    stickers.map(s => [
      s.p.join(",")+"|"+s.n.join(","),
      s.color
    ])
  );
}

function drawCube(sequence) {
  const map=cubeState(sequence);
  const svg=$("cubeSvg");
  svg.innerHTML="";

  const NS="http://www.w3.org/2000/svg";

  const project=([x,y,z]) => [
    140+(x-z)*31,
    91-y*31-(x+z)*15.5
  ];

  const faces=[
    {normal:[0,0,1],origin:[-1,1,1],u:[1,0,0],v:[0,-1,0]},
    {normal:[0,1,0],origin:[-1,1,-1],u:[1,0,0],v:[0,0,1]},
    {normal:[1,0,0],origin:[1,1,1],u:[0,0,-1],v:[0,-1,0]}
  ];

  faces.forEach(face => {
    for(let row=0;row<3;row++) {
      for(let col=0;col<3;col++) {
        const center=face.origin.map((v,i) =>
          v+face.u[i]*(col-1)+face.v[i]*(row-1)
        );

        const corners=[
          [-.48,-.48],[.48,-.48],
          [.48,.48],[-.48,.48]
        ].map(([a,b]) =>
          project(center.map((v,i) =>
            v+face.u[i]*a+face.v[i]*b
          ))
        );

        const color=map.get(
          center.join(",")+"|"+face.normal.join(",")
        ) || "U";

        const poly=document.createElementNS(NS,"polygon");

        poly.setAttribute(
          "points",
          corners.map(p=>p.join(",")).join(" ")
        );

        poly.setAttribute("fill",colors[color]);
        poly.setAttribute("stroke","#222");
        poly.setAttribute("stroke-width","1.5");

        svg.append(poly);
      }
    }
  });
}

/* START */

showScramble();
render();

if(data.inspection) beginInspection();

requestAnimationFrame(update);

window.addEventListener("resize",() => {
  if($("statsPage").classList.contains("active")) {
    drawGraph(session().solves);
  }
});
