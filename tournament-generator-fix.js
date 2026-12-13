// generator-fix.js
// Streng 2-lagsfordeling: hovedposisjoner fordeles jevnt før nivå/sekundærposisjon vurderes.

(() => {
  const POSITION_STRENGTH_WEIGHTS = {
    Keeper: 2,
    Forsvar: 8,
    Midtbane: 7,
    Spiss: 8
  };

  const POSITION_COUNT_WEIGHTS = {
    Keeper: 12,
    Forsvar: 4,
    Midtbane: 3,
    Spiss: 4
  };

  const localShuffle = input => {
    const arr = [...input];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  const primaryPosition = player => player?.positions?.[0] || "Valgfri";

  const contribution = (player, position) => {
    if (!Array.isArray(player?.positions)) return 0;
    const index = player.positions.indexOf(position);
    if (index === 0) return 1;
    if (index > 0) return 0.55;
    return 0;
  };

  const weightedPositionCount = (team, position) =>
    team.players.reduce((sum, player) => sum + contribution(player, position), 0);

  const weightedPositionAverage = (team, position) => {
    let count = 0;
    let levelTotal = 0;

    team.players.forEach(player => {
      const weight = contribution(player, position);
      if (!weight) return;
      count += weight;
      levelTotal += weight * (Number(player.level) || 0);
    });

    return count > 0 ? levelTotal / count : null;
  };

  const primaryCountsBalanced = teams => {
    const positions = new Set(
      teams.flatMap(team => team.players.map(primaryPosition))
    );

    for (const position of positions) {
      const counts = teams.map(team =>
        team.players.filter(player => primaryPosition(player) === position).length
      );
      if (Math.abs(counts[0] - counts[1]) > 1) return false;
    }

    return true;
  };

  const strictScore = teams => {
    const totalLevels = teams.map(team =>
      team.players.reduce((sum, player) => sum + (Number(player.level) || 0), 0)
    );

    let score = Math.abs(totalLevels[0] - totalLevels[1]) * 24;
    const positions = ["Keeper", "Forsvar", "Midtbane", "Spiss"];

    positions.forEach(position => {
      const avgA = weightedPositionAverage(teams[0], position);
      const avgB = weightedPositionAverage(teams[1], position);
      const strengthWeight = POSITION_STRENGTH_WEIGHTS[position] || 5;
      const countWeight = POSITION_COUNT_WEIGHTS[position] || 2.5;

      if (avgA !== null && avgB !== null) {
        score += Math.abs(avgA - avgB) * strengthWeight * 9;
      } else if (avgA !== avgB) {
        // Hvis bare ett lag har dekning på en posisjon, er det svært uønsket.
        score += countWeight * 500;
      }

      const countDiff = Math.abs(
        weightedPositionCount(teams[0], position) -
        weightedPositionCount(teams[1], position)
      );
      score += countDiff * countWeight * 8;
    });

    return score;
  };

  function makeStrictCandidate(players) {
    const groups = new Map();

    players.forEach(player => {
      const position = primaryPosition(player);
      if (!groups.has(position)) groups.set(position, []);
      groups.get(position).push(player);
    });

    const teams = [
      { players: [], levelSum: 0 },
      { players: [], levelSum: 0 }
    ];

    // Varier rekkefølgen på posisjonsgruppene slik at oddetall ikke alltid havner likt.
    const shuffledGroups = localShuffle([...groups.values()]);

    shuffledGroups.forEach(group => {
      const shuffled = localShuffle(group);

      while (shuffled.length >= 2) {
        const first = shuffled.pop();
        const second = shuffled.pop();

        if (Math.random() < 0.5) {
          teams[0].players.push(first);
          teams[1].players.push(second);
        } else {
          teams[0].players.push(second);
          teams[1].players.push(first);
        }
      }

      if (shuffled.length === 1) {
        const player = shuffled.pop();
        let target = 0;

        if (teams[1].players.length < teams[0].players.length) target = 1;
        else if (teams[1].players.length === teams[0].players.length) target = Math.random() < 0.5 ? 0 : 1;

        teams[target].players.push(player);
      }
    });

    teams.forEach(team => {
      team.levelSum = team.players.reduce(
        (sum, player) => sum + (Number(player.level) || 0),
        0
      );
    });

    return teams;
  }

  // History is scoped to the selected roster and team count, not team labels.
  const histories = new Map();
  function chooseVariedTeams(players, count, previousTeams) {
    const ids = new Map(players.map((p,i) => [p, String(p.id ?? p.name ?? i)]));
    const roster = JSON.stringify([count, players.map(p => ids.get(p)).sort()]);
    let history = histories.get(roster) || [];
    const signature = teams => JSON.stringify(teams.map(t => JSON.stringify(t.players.map(p => ids.get(p)).sort())).sort());
    const pairs = teams => teams.flatMap(t => t.players.flatMap((p,i) => t.players.slice(i+1).map(q => JSON.stringify([ids.get(p),ids.get(q)].sort()))));
    if (previousTeams?.length) {
      const key = signature(previousTeams);
      if (history[0]?.key !== key) history = [{key,pairs:pairs(previousTeams)},...history].slice(0,8);
    }
    const stats = createMultiTeamStats(players,count);
    const candidates = new Map();
    let bestScore = Infinity;
    for (let i=0;i<5000;i++) {
      const teams = count === 2 ? makeStrictCandidate(players) :
        (i % 4 === 0 ? generateTeamsOnce(players,count) : distributeSmart(players,count,stats));
      teams.forEach(t => { t.levelSum = t.players.reduce((s,p)=>s+(Number(p.level)||0),0); });
      if (count === 2 && !primaryCountsBalanced(teams)) continue;
      const key = signature(teams);
      if (candidates.has(key)) continue;
      const score = count === 2 ? strictScore(teams) : multiTeamScore(teams,stats);
      candidates.set(key,{teams,key,score});
      bestScore = Math.min(bestScore,score);
    }
    const all = [...candidates.values()].sort((a,b)=>a.score-b.score);
    if (!all.length) return generateTeamsOnce(players,count);
    // Allow a modest balance tradeoff, but never repeat the previous split if an alternative exists.
    const limit = bestScore + Math.max(60, bestScore * 0.15);
    const different = all.filter(c=>c.key !== history[0]?.key);
    const good = different.filter(c=>c.score<=limit);
    const pool = good.length ? good : different.length ? different.slice(0,3) : all;
    const recentPairs = new Map();
    history.forEach((h,i)=>h.pairs.forEach(p=>recentPairs.set(p,(recentPairs.get(p)||0)+(history.length-i))));
    const fresh = pool.filter(c=>!history.some(h=>h.key===c.key));
    const choices = fresh.length ? fresh : pool;
    choices.forEach(c=>{
      c.pairs = pairs(c.teams);
      const overlap = c.pairs.reduce((s,p)=>s+(recentPairs.get(p)||0),0);
      c.rank = c.score + overlap * 12 + Math.random()*30;
    });
    choices.sort((a,b)=>a.rank-b.rank);
    const chosen = choices[0];
    histories.set(roster,[{key:chosen.key,pairs:chosen.pairs},...history].slice(0,8));
    return localShuffle(chosen.teams);
  }
  window.reshuffleTournamentTeams = function(previousTeams) {
    return chooseVariedTeams(previousTeams.flatMap(t=>t.players), previousTeams.length, previousTeams);
  };
  window.generateTeams = function(selectedPlayers, numberOfTeams = 2) {
    return chooseVariedTeams(selectedPlayers, Number(numberOfTeams));
  };
})();
