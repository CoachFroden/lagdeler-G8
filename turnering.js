console.log("Turnering lastet");

/* =========================
   GLOBAL STATE
========================= */

let tournament = {
  phase: "series",
  teams: [],
  fixtures: [],
  currentMatch: null,
  table: {}
};

let loanRotation = [];
let tableOpen = false;
let pendingTeams = null;
let tournamentRound = 1;

let timer = {
  duration: 180,      // default 3 minutter
  remaining: 180,
  interval: null,
  running: false,
  started: false,
  lastTick: 0
};

/* =========================
   INIT
========================= */

const savedTeams = JSON.parse(
  localStorage.getItem("g8_tournament_teams") || "null"
);

if (!savedTeams) {
  document.getElementById("tournamentContainer").innerHTML =
    "<p>Ingen lag funnet. Gå tilbake og generer lag først.</p>";
} else {
  initializeTournament(savedTeams);
}

function initializeTournament(teams) {
  tournament.teams = teams.map((t, i) => ({
    id: i,
    name: `Lag ${i + 1}`,
    players: t.players
  }));

  tournament.table = {};
  tournament.teams.forEach(team => {
    tournament.table[team.id] = {
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0
    };
  });

  startSeries();
}

/* =========================
   OVERVIEW
========================= */


/* =========================
   START SERIE
========================= */

function startSeries() {
  tournament.phase = "series";
  tableOpen = false;

  tournament.fixtures = generateRoundRobin(tournament.teams);
  tournament.fixtures = scheduleWithNoBackToBack(tournament.fixtures);
  
  tournament.totalSeriesMatches = tournament.fixtures.length;
  tournament.seriesMatchIndex = 0;

  initializeLoanRotation();   // <-- legg til denne
  loadNextMatch();

}

/* =========================
   GENERER ALLE MØTER ALLE
========================= */

function generateRoundRobin(teams) {
  const matches = [];

  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      matches.push({
        home: teams[i].id,
        away: teams[j].id
      });
    }
  }

  return matches;
}

/* =========================
   SHUFFLE
========================= */

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* =========================
   UNNGÅ BACK-TO-BACK
========================= */

function scheduleWithNoBackToBack(matches) {
  const pool = shuffle(matches);
  const result = [];
  let lastTeams = [];

  while (pool.length) {
    let index = pool.findIndex(m =>
      !lastTeams.includes(m.home) &&
      !lastTeams.includes(m.away)
    );

    if (index === -1) index = 0;

    const next = pool.splice(index, 1)[0];
    result.push(next);
    lastTeams = [next.home, next.away];
  }

  return result;
}

/* =========================
   LAST NESTE KAMP
========================= */

function loadNextMatch() {
if (tournament.fixtures.length === 0) {
    if (tournament.phase === "series") showSeriesComplete();
    else if (tournament.phase === "freeplay") startFreeplay();
    return;
  }

  const match = tournament.fixtures.shift();

if (tournament.phase === "series") {
  tournament.seriesMatchIndex++;
}

  tournament.currentMatch = {
    ...match,
    homeGoals: 0,
    awayGoals: 0,
	finished: false
  };
  
  tournament.currentMatch.loan = assignLoanPlayer(tournament.currentMatch);
  
  timer.remaining = timer.duration;
  timer.running = false;
  timer.started = false;
  clearInterval(timer.interval);

  renderCurrentMatch();
}

/* =========================
   RENDER AKTIV KAMP
========================= */

function renderCurrentMatch() {
  const container = document.getElementById("tournamentContainer");
  const m = tournament.currentMatch;

  const home = tournament.teams.find(t => t.id === m.home);
  const away = tournament.teams.find(t => t.id === m.away);
  
  let homePlayersHtml = home.players.map(p => p.name).join(", ");
  let awayPlayersHtml = away.players.map(p => p.name).join(", ");

  
if (m.loan) {

  m.loan.home.forEach(player => {
    homePlayersHtml += `, <span style="color:#ef4444;">${player.name}</span>`;
  });

  m.loan.away.forEach(player => {
    awayPlayersHtml += `, <span style="color:#ef4444;">${player.name}</span>`;
  });
}
  
let matchInfo = "";

if (tournament.phase === "series") {
  matchInfo = `<div class="match-progress" style="display:grid;justify-items:center;gap:7px;width:min(90%,360px);margin:14px auto 18px;padding:14px 18px;border:1px solid #26394d;border-radius:16px;background:#101e30;text-align:center;box-sizing:border-box"><small style="color:#91a5ba;font-size:11px;letter-spacing:.12em">SERIESPILL · RUNDE ${tournamentRound}</small><strong style="font-size:22px;line-height:1.2;color:#e5edf5">Kamp ${tournament.seriesMatchIndex} av ${tournament.totalSeriesMatches}</strong><div class="match-progress-track" style="display:flex;gap:4px;width:100%;height:5px;margin:3px 0" role="progressbar" aria-label="Kamper gjennomført" aria-valuemin="0" aria-valuemax="${tournament.totalSeriesMatches}" aria-valuenow="${tournament.seriesMatchIndex-1}">${Array.from({length:tournament.totalSeriesMatches},(_,i)=>'<span class="'+(i<tournament.seriesMatchIndex-1?'done':i===tournament.seriesMatchIndex-1?'current':'')+'" style="display:block;flex:1;min-width:0;height:5px;border-radius:5px;background:'+(i<tournament.seriesMatchIndex-1?'#43856a':i===tournament.seriesMatchIndex-1?'#8ac8ef':'#26394d')+'"></span>').join("")}</div><small style="color:#91a5ba;font-size:12px">${tournament.seriesMatchIndex-1} ${tournament.seriesMatchIndex===2?"kamp":"kamper"} gjennomført</small></div>`;
}

  container.innerHTML = `




  ${matchInfo}
    <div class="controls">
	
	
    <div style="
      display:flex;
      justify-content:space-between;
      align-items:center;
      font-size:13px;
      opacity:0.7;
      margin-bottom:6px;
    ">
      <span onclick="goHome()" style="cursor:pointer;">← Hjem</span>
      <span onclick="resetTournament()" style="cursor:pointer;">Nullstill</span>
    </div>

      <div style="text-align:center; margin-bottom:10px;">
        <h1 id="matchTimer">${matchClockMarkup()}</h1>

        <div style="margin:6px 0;">
          <button class="match-adjust" onclick="changeDuration(-60)">-1 min</button>
          <button class="match-adjust" onclick="changeDuration(60)">+1 min</button>
        </div>

        <div>
          <button id="matchMainBtn" class="${timer.started ? "match-reset" : "match-start"}" onclick="toggleMatch()" ${m.finished ? "hidden" : ""}>${timer.started ? "Stopp" : "Start"}</button>
          <button id="matchPauseBtn" class="match-pause" onclick="togglePause()" ${!timer.started || m.finished ? "hidden" : ""}>${timer.running ? "Pause" : "Fortsett"}</button>
          <button class="match-reset" onclick="resetTimer()">Reset</button>
        </div>
      </div>

      <div style="display:flex; justify-content:space-around; align-items:center; margin:20px 0;">

        <div style="text-align:center;">
  <h3>${home.name}</h3>
  <div style="font-size:12px; opacity:0.7; margin-bottom:6px;">
    ${homePlayersHtml}
  </div>
  <button class="goal-btn plus" onclick="addGoal('home')">+</button>
  <div class="score">${m.homeGoals}</div>
  <button class="goal-btn minus" onclick="removeGoal('home')">−</button>
</div>

        <div style="text-align:center; padding:0 10px;">
          <h2 style="margin:0;">
            ${
              "Serie"
            }
          </h2>
        </div>

     <div style="text-align:center;">
  <h3>${away.name}</h3>
  <div style="font-size:12px; opacity:0.7; margin-bottom:6px;">
    ${awayPlayersHtml}
  </div>
  <button class="goal-btn plus" onclick="addGoal('away')">+</button>
  <div class="score">${m.awayGoals}</div>
  <button class="goal-btn minus" onclick="removeGoal('away')">−</button>
</div>

      </div>

      <div class="match-confirm-wrap" id="matchConfirmWrap" ${m.finished ? "" : "hidden"}>
        <button class="match-confirm" onclick="confirmResult()">✓ Godkjenn resultat</button>
      </div>

    </div>
	${renderUpcomingMatches()}

    ${renderTable()}
  `;
  updateTimerDisplay();
}


/* =========================
   MÅLKNAPPER
========================= */

function addGoal(team) {
  if (team === "home") {
    tournament.currentMatch.homeGoals++;
  } else {
    tournament.currentMatch.awayGoals++;
  }
  renderCurrentMatch();
}

function removeGoal(team) {
  if (team === "home" && tournament.currentMatch.homeGoals > 0) {
    tournament.currentMatch.homeGoals--;
  }

  if (team === "away" && tournament.currentMatch.awayGoals > 0) {
    tournament.currentMatch.awayGoals--;
  }

  renderCurrentMatch();
}

/* =========================
   GODKJENN RESULTAT
========================= */

function confirmResult() {
  const m = tournament.currentMatch;
  const table = tournament.table;

  table[m.home].played++;
  table[m.away].played++;

  table[m.home].goalsFor += m.homeGoals;
  table[m.home].goalsAgainst += m.awayGoals;

  table[m.away].goalsFor += m.awayGoals;
  table[m.away].goalsAgainst += m.homeGoals;

  if (m.homeGoals > m.awayGoals) {
    table[m.home].wins++;
    table[m.home].points += 3;
    table[m.away].losses++;
  } else if (m.homeGoals < m.awayGoals) {
    table[m.away].wins++;
    table[m.away].points += 3;
    table[m.home].losses++;
  } else {
    table[m.home].draws++;
    table[m.away].draws++;
    table[m.home].points++;
    table[m.away].points++;
  }
  
  renderTable();
  loadNextMatch();
}

function showSeriesComplete() {
  clearInterval(timer.interval);
  timer.running = false;
  tournament.phase = "complete";
  tableOpen = false;
  const total = tournament.totalSeriesMatches;
  document.getElementById("tournamentContainer").innerHTML = `
    <div class="controls" style="text-align:center;padding:28px 18px">
      <div style="color:#91a5ba;font-size:12px;letter-spacing:.12em">SERIESPILL</div>
      <h2 style="margin:10px 0">Alle kamper gjennomført</h2>
      <p style="color:#a7bdd1">${total} av ${total} kamper ferdig</p>
      <div style="height:5px;background:#43856a;border-radius:5px;max-width:320px;margin:16px auto"></div>
      <p style="color:#a7bdd1">Vinnerlaget er klart til å avsløres!</p>
    </div>
    ${renderTable()}
    <div style="display:flex;justify-content:center;margin:24px auto">
      <button class="match-confirm" onclick="showWinnerScreen()">🏆 Avslør vinnerlaget</button>
    </div>
  `;
}

function getSortedTable() {
  return tournament.teams
    .map(team => ({
      id: team.id,
      name: team.name,
      ...tournament.table[team.id],
      goalDiff:
        tournament.table[team.id].goalsFor -
        tournament.table[team.id].goalsAgainst
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
      return b.goalsFor - a.goalsFor;
    });
}

function renderTable() {
  const sorted = getSortedTable();

  let html = `
    <details class="controls match-table" style="margin-top:20px;" ${tableOpen ? "open" : ""} ontoggle="tableOpen = this.open">
      <summary><span>Tabell</span><span class="table-toggle-label"></span></summary>
      <table style="width:100%; text-align:center; border-collapse:collapse;">
        <tr>
          <th>Lag</th>
          <th>K</th>
          <th>MF</th>
          <th>P</th>
        </tr>
  `;

sorted.forEach(row => {
  html += `
    <tr data-team-name="${row.name}">
      <td>
        <span 
          style="cursor:pointer; font-weight:600;"
          onclick="toggleTeamDetails('${row.name}')"
        >
          ${row.name}
        </span>
      </td>
      <td>${row.played}</td>
      <td>${row.goalDiff}</td>
      <td><strong>${row.points}</strong></td>
    </tr>
  `;
});

  html += "</table></details>";

  return html;
}

function matchClockMarkup() {
  return timer.remaining < 0 ? '0:00 <span class="match-overtime" style="font-size:.4em;font-weight:650;white-space:nowrap">(' + formatTime(-timer.remaining) + ' overtid)</span>' : formatTime(timer.remaining);
}

function matchClockText() {
  return timer.remaining < 0 ? "0:00 (" + formatTime(-timer.remaining) + " overtid)" : formatTime(timer.remaining);
}

function tickMatch() {
  if (!timer.running) return;
  const now = Date.now();
  const elapsed = Math.floor((now - timer.lastTick) / 1000);
  if (elapsed > 0) {
    timer.remaining -= elapsed;
    timer.lastTick += elapsed * 1000;
  }
  updateTimerDisplay();
}

function startTimer() {
  if (timer.running || tournament.currentMatch?.finished) return;
  timer.started = true;
  timer.running = true;
  timer.lastTick = Date.now();
  clearInterval(timer.interval);
  timer.interval = setInterval(tickMatch, 200);
  updateTimerDisplay();
}

function toggleMatch() {
  if (!timer.started) { startTimer(); return; }
  if (!confirm("Vil du avslutte kampen?")) { tickMatch(); return; }
  tickMatch();
  clearInterval(timer.interval);
  timer.running = false;
  tournament.currentMatch.finished = true;
  updateTimerDisplay();
}

function togglePause() {
  if (!timer.started || tournament.currentMatch?.finished) return;
  if (timer.running) {
    tickMatch();
    clearInterval(timer.interval);
    timer.running = false;
    updateTimerDisplay();
  } else startTimer();
}

function resetTimer() {
  if (timer.started && !confirm("Vil du nullstille kampklokken?")) return;
  clearInterval(timer.interval);
  timer.running = false;
  timer.started = false;
  timer.remaining = timer.duration;
  if (tournament.currentMatch) tournament.currentMatch.finished = false;
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const m = tournament.currentMatch;
  const el = document.getElementById("matchTimer");
  if (el) {
    el.innerHTML = matchClockMarkup();
    el.style.color = timer.remaining <= 0 ? "#ef4444" : "#e5e7eb";
  }
  const main = document.getElementById("matchMainBtn");
  if (main) {
    main.hidden = !!m?.finished;
    main.textContent = timer.started ? "Stopp" : "Start";
    main.className = timer.started ? "match-reset match-stop" : "match-start";
  }
  const pause = document.getElementById("matchPauseBtn");
  if (pause) {
    pause.hidden = !timer.started || !!m?.finished;
    pause.textContent = timer.running ? "Pause" : "Fortsett";
  }
  const wrap = document.getElementById("matchConfirmWrap");
  if (wrap) wrap.hidden = !m?.finished;
  document.querySelectorAll(".match-adjust").forEach(b => b.disabled = timer.started);
}

function changeDuration(delta) {
  if (timer.started) return;
  timer.duration = Math.max(30, Math.min(900, timer.duration + delta));
  timer.remaining = timer.duration;
  updateTimerDisplay();
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function startFreeplay() {
  clearInterval(timer.interval);
  timer.running = false;
  tournament.phase = "freeplay";

  document.getElementById("tournamentContainer").innerHTML = `
    <div class="controls">
      <h2>🎉 Turnering ferdig</h2>
      <button onclick="startFreeMatch()">Ny kamp</button>
    </div>
    ${renderTable()}
  `;
}

function startFreeMatch() {
  const sortedByPlayed = [...tournament.teams]
    .sort((a, b) =>
      tournament.table[a.id].played -
      tournament.table[b.id].played
    );

  const home = sortedByPlayed[0];
  const away = sortedByPlayed[1];

  tournament.currentMatch = {
    home: home.id,
    away: away.id,
    homeGoals: 0,
    awayGoals: 0,
	finished: false
  };

  timer.remaining = timer.duration;
  timer.running = false;
  timer.started = false;
  clearInterval(timer.interval);

  renderCurrentMatch();
}

function goHome() {
  window.location.href = "index.html";
}

function resetTournament() {
  if (!confirm("Er du sikker på at du vil nullstille turneringen?")) return;

  initializeTournament(
    JSON.parse(localStorage.getItem("g8_tournament_teams"))
  );
}

function showWinnerScreen() {
  const sorted = getSortedTable();
  const winner = sorted[0];
  if (!winner || tournament.phase !== "complete") return;
  tournament.phase = "revealed";
  const winners = sorted.filter(row => row.points === winner.points && row.goalDiff === winner.goalDiff && row.goalsFor === winner.goalsFor);
  const escapeName = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const winnerNames = winners.map(row => row.name.toUpperCase()).join(" & ");
  const playerNames = winners.map(row => tournament.teams.find(t => t.id === row.id).players.map(p => escapeName(p.name)).join(", ")).join("<br>");

  document.getElementById("tournamentContainer").innerHTML = `
    <div class="controls" style="position:relative; overflow:hidden; text-align:center; padding:40px 20px;">
      
      <h1 style="font-size:42px; margin-bottom:10px;">
        🏆 ${winners.length > 1 ? "DELT SEIER" : "VINNER"}
      </h1>

      <h2 style="font-size:36px; margin:10px 0;">
        ${winnerNames}
      </h2>

      <div style="opacity:0.8; margin-bottom:20px;">
        ${playerNames}
      </div>

   <canvas id="confettiCanvas"
  style="
    position:absolute;
    top:0;
    left:0;
    width:100%;
    height:100%;
    pointer-events:none;
  ">
</canvas>


      <div style="margin-top:30px;">
        <button class="match-confirm" onclick="prepareNewRound()">↻ Ny runde med nye lag</button>
        <div style="margin-top:10px"><button class="match-adjust" onclick="startFreeplay()">Fortsett med frispill</button></div>
      </div>

    </div>

    ${renderTable()}
  `;

  startFireworks();
}

function prepareNewRound() {
  if (!["revealed","complete","newRound"].includes(tournament.phase)) return;
  if (typeof window.reshuffleTournamentTeams !== "function") {
    alert("Lagshuffleren kunne ikke lastes. Prøv igjen etter å ha oppdatert siden.");
    return;
  }
  const previous = pendingTeams || tournament.teams;
  pendingTeams = window.reshuffleTournamentTeams(previous);
  tournament.phase = "newRound";
  const escape = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const cards = pendingTeams.map((team,i) => `
    <div style="padding:12px;border:1px solid #34516d;border-radius:12px;background:#101e30;text-align:left">
      <strong>Lag ${i+1}</strong>
      <small style="float:right;color:#a7bdd1">${team.players.length} spillere</small>
      <div style="margin-top:8px;font-size:14px;line-height:1.5;color:#dbeafe">${team.players.map(p=>escape(p.name)).join(", ")}</div>
    </div>`).join("");
  document.getElementById("tournamentContainer").innerHTML = `
    <div class="controls" style="text-align:center;padding:20px 12px">
      <small style="color:#91a5ba;letter-spacing:.1em">RUNDE ${tournamentRound+1}</small>
      <h2>Nye lag</h2>
      <p style="color:#a7bdd1">${pendingTeams.reduce((n,t)=>n+t.players.length,0)} spillere · ${pendingTeams.length} lag · ${formatTime(timer.duration)} per kamp</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:16px 0">${cards}</div>
      <button class="match-confirm" onclick="startNewRound()">Start ny runde</button>
      <div><button class="match-adjust" onclick="prepareNewRound()">Shuffle igjen</button></div>
    </div>`;
}
function startNewRound() {
  if (tournament.phase !== "newRound" || !pendingTeams) return;
  const teams = pendingTeams;
  pendingTeams = null;
  tournamentRound++;
  localStorage.setItem("g8_tournament_teams", JSON.stringify(teams));
  initializeTournament(teams);
}

function startFireworks() {
  const canvas = document.getElementById("confettiCanvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");

  canvas.width = canvas.offsetWidth;
  canvas.height = canvas.offsetHeight;

  const pieces = [];
  const colors = ["#22c55e", "#06b6d4", "#facc15", "#ef4444", "#a855f7"];

  for (let i = 0; i < 120; i++) {
    pieces.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height - canvas.height,
      size: Math.random() * 8 + 4,
      speedY: Math.random() * 3 + 2,
      speedX: Math.random() * 2 - 1,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360
    });
  }

  const endTime = performance.now() + 6000;
  function update() {
    if (!canvas.isConnected || performance.now() >= endTime) { ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    pieces.forEach(p => {
      p.y += p.speedY;
      p.x += p.speedX;
      p.rotation += 5;

      if (p.y > canvas.height) {
        p.y = -10;
        p.x = Math.random() * canvas.width;
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation * Math.PI / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size);
      ctx.restore();
    });

    requestAnimationFrame(update);
  }

  update();

  // Stopp etter 6 sekunder
  setTimeout(() => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, 6000);
}

function renderUpcomingMatches() {

  if (tournament.phase !== "series") return "";

  const next1 = tournament.fixtures[0];
  const next2 = tournament.fixtures[1];

  let html = `<div style="
      margin-top:14px;
      text-align:center;
    ">`;

  if (next1) {
    const teamA = tournament.teams.find(t => t.id === next1.home);
    const teamB = tournament.teams.find(t => t.id === next1.away);

    html += `
      <div style="
        font-size:15px;
        font-weight:600;
        color:#22c55e;
        margin-bottom:4px;
      ">
        Neste: ${teamA.name} vs ${teamB.name}
      </div>
    `;
  }

  if (next2) {
    const teamA = tournament.teams.find(t => t.id === next2.home);
    const teamB = tournament.teams.find(t => t.id === next2.away);

    html += `
      <div style="
        font-size:13px;
        opacity:0.6;
      ">
        Deretter: ${teamA.name} vs ${teamB.name}
      </div>
    `;
  }

  html += `</div>`;

  return html;
}

function initializeLoanRotation() {

  const sizeCount = {};
  tournament.teams.forEach(t => {
    const size = t.players.length;
    sizeCount[size] = (sizeCount[size] || 0) + 1;
  });

  let targetSize = null;
  let maxCount = 0;

  for (const size in sizeCount) {
    if (sizeCount[size] > maxCount) {
      maxCount = sizeCount[size];
      targetSize = parseInt(size, 10);
    }
  }

  loanRotation = [];

  tournament.teams.forEach(team => {
    if (team.players.length >= targetSize) {
      team.players.forEach(player => {
        loanRotation.push({
          player,
          fromTeamId: team.id
        });
      });
    }
  });

  loanRotation.sort(() => Math.random() - 0.5);
}

function pickLoanPlayer(excludedTeamIds) {

  for (let i = 0; i < loanRotation.length; i++) {
    const entry = loanRotation[i];

    if (!excludedTeamIds.includes(entry.fromTeamId)) {

      loanRotation.push(loanRotation.splice(i, 1)[0]);

      return entry.player;
    }
  }

  return null;
}

function assignLoanPlayer(match) {

  const home = tournament.teams.find(t => t.id === match.home);
  const away = tournament.teams.find(t => t.id === match.away);

  const sizeCount = {};
  tournament.teams.forEach(t => {
    const size = t.players.length;
    sizeCount[size] = (sizeCount[size] || 0) + 1;
  });

  let targetSize = null;
  let maxCount = 0;

  for (const size in sizeCount) {
    if (sizeCount[size] > maxCount) {
      maxCount = sizeCount[size];
      targetSize = parseInt(size, 10);
    }
  }

  const neededHome = Math.max(0, targetSize - home.players.length);
  const neededAway = Math.max(0, targetSize - away.players.length);

  const loans = { home: [], away: [] };

  const excluded = [home.id, away.id];

  for (let i = 0; i < neededHome; i++) {
    const p = pickLoanPlayer(excluded);
    if (p) loans.home.push(p);
  }

  for (let i = 0; i < neededAway; i++) {
    const p = pickLoanPlayer(excluded);
    if (p) loans.away.push(p);
  }

  return loans;
}

function toggleTeamDetails(teamName) {

  const existing = document.getElementById("team-details-" + teamName);

  if (existing) {
    existing.remove();
    return;
  }

  const team = tournament.teams.find(t => t.name === teamName);

  if (!team) return;

  const row = document.querySelector(
    `[data-team-name="${teamName}"]`
  );

  if (!row) return;

  const detailsRow = document.createElement("tr");
  detailsRow.id = "team-details-" + teamName;

  const td = document.createElement("td");
  td.colSpan = 4;

  td.style.padding = "8px";
  td.style.fontSize = "13px";
  td.style.opacity = "0.8";

  td.innerHTML = team.players.map(p => p.name).join(", ");

  detailsRow.appendChild(td);

  row.after(detailsRow);
}