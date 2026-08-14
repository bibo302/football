// coach-assistant.js — Fully local, rule-based "AI". No network, no paid AI API.
// Generates pre-match/post-match reports and answers predefined coaching questions.

const STANDARD_DISCLAIMER =
  "This is a general, rule-based analysis generated locally in your browser. It is not written by a " +
  "professional coach, does not guarantee any match result, and must not be used as betting advice.";

function countChar(ch, str) {
  if (!str) return 0;
  return str.split('').filter(c => c === ch).length;
}

function pressingSuggestion(input) {
  if ((input.opponentGoalsAgainst || 0) >= 8) {
    return 'Opponent has conceded often — a high press to force turnovers in dangerous areas could pay off.';
  }
  return 'Use a mid-block press to conserve energy, since there is no strong evidence the opponent is error-prone under pressure.';
}
function defensiveSuggestion(input) {
  if ((input.opponentGoalsFor || 0) >= 8) {
    return "Given the opponent's recent scoring output, prioritize defensive compactness and reduce space between defensive and midfield lines.";
  }
  return 'Standard defensive shape should suffice; no unusual attacking threat is evident from available data.';
}
const buildUpSuggestion = () => 'Build from the back with short combinations through midfield, switching play when the opponent narrows their press.';
const counterattackSuggestion = () => 'When regaining possession in wide areas, look to release runners quickly before the opponent resets defensive shape.';

const CoachAssistant = {
  DISCLAIMER: STANDARD_DISCLAIMER,

  generatePreMatchReport(input) {
    const sections = [];
    const dataUsed = [];
    const missing = [];

    if (input.recentFormation) {
      sections.push({ heading: 'Recommended Formation',
        body: `Based on ${input.teamName}'s most recent recorded lineup, continue using ${input.recentFormation} unless injuries force a change.`,
        label: 'ai' });
      dataUsed.push('Most recent lineup formation');
    } else {
      sections.push({ heading: 'Recommended Formation',
        body: 'No recent formation data is available, so this suggestion is generic: a balanced 4-3-3 is a safe default that covers width and central control.',
        label: 'ai' });
      missing.push('Recent formation data');
    }

    const teamWins = countChar('W', input.teamForm);
    const oppGF = input.opponentGoalsFor || 0;
    if (oppGF >= 8) {
      sections.push({ heading: 'Suggested Tactical Approach',
        body: `${input.opponentName} has been scoring frequently in recent matches. Prioritize defensive compactness and limit space between the lines.`, label: 'ai' });
      dataUsed.push('Opponent recent goals scored');
    } else if (teamWins >= 3) {
      sections.push({ heading: 'Suggested Tactical Approach',
        body: `${input.teamName} has strong recent results (${input.teamForm || 'n/a'}). Recommendation: maintain the same successful structure rather than making major changes.`, label: 'ai' });
      dataUsed.push('Team recent form string');
    } else {
      sections.push({ heading: 'Suggested Tactical Approach',
        body: 'Recent form is mixed or unavailable, so no strong structural change is recommended beyond standard game-plan discipline.', label: 'ai' });
      if (!input.teamForm) missing.push('Team recent form');
    }

    if (input.opponentGoalsFor != null && input.opponentGoalsAgainst != null) {
      const profile = input.opponentGoalsFor > input.opponentGoalsAgainst
        ? 'an attack-leaning profile (scoring more than conceding recently)' : 'a more conservative recent output';
      sections.push({ heading: 'Opponent Strengths',
        body: `${input.opponentName} shows ${profile}. Goals for: ${input.opponentGoalsFor}, goals against: ${input.opponentGoalsAgainst} over recent matches.`, label: 'calculated' });
      dataUsed.push('Opponent goals for/against');
      sections.push({ heading: 'Opponent Weaknesses',
        body: input.opponentGoalsAgainst >= 8
          ? `${input.opponentName} has conceded frequently recently — attacking transitions and direct play into space behind the defense may be effective.`
          : 'No clear defensive weakness is evident from recent goals-against data alone.', label: 'ai' });
    } else {
      sections.push({ heading: 'Opponent Strengths / Weaknesses',
        body: 'This recommendation is generic because opponent goal statistics are missing from the free data plan.', label: 'missing' });
      missing.push('Opponent goals for/against');
    }

    sections.push({ heading: 'Pressing Suggestions', body: pressingSuggestion(input), label: 'ai' });
    sections.push({ heading: 'Defensive Suggestions', body: defensiveSuggestion(input), label: 'ai' });
    sections.push({ heading: 'Build-up Suggestions', body: buildUpSuggestion(), label: 'ai' });
    sections.push({ heading: 'Counterattack Suggestions', body: counterattackSuggestion(), label: 'ai' });

    sections.push({ heading: 'Home/Away Note',
      body: input.isHome
        ? `${input.teamName} plays at home for this fixture; home form and crowd support may be a factor, though the free plan does not quantify a home/away split.`
        : `${input.teamName} plays away for this fixture; travel and away form differences are not quantified in the free data plan.`,
      label: 'missing' });
    missing.push('Split home vs away performance statistics');

    sections.push({ heading: 'Set-Piece Notes', body: 'Detailed set-piece statistics (e.g., set-piece goal counts) are not available in the current free data plan.', label: 'missing' });

    sections.push({ heading: 'Three Match Objectives',
      body: '1. Control central midfield areas to dictate tempo.\n2. Stay compact defensively when out of possession.\n3. Capitalize on transitions after regaining the ball.', label: 'ai' });

    sections.push({ heading: 'Short Team Briefing',
      body: `Facing ${input.opponentName}: focus on discipline in shape, communicate on set pieces, and execute the game plan built from the data above. ${STANDARD_DISCLAIMER}`, label: 'ai' });

    return {
      title: `Pre-Match Report: ${input.teamName} vs ${input.opponentName}`,
      sections, dataUsed, assumptions: ['None beyond standard tactical principles.'],
      missingInformation: missing.length ? missing : ['None'], disclaimer: STANDARD_DISCLAIMER
    };
  },

  generatePostMatchReport(fixture, events, statsList) {
    const sections = [];
    const dataUsed = ['Final score', 'Match events'];
    const missing = [];

    const score = `${fixture.teams.home.name} ${fixture.goals?.home ?? 0} - ${fixture.goals?.away ?? 0} ${fixture.teams.away.name}`;
    sections.push({ heading: 'Final Score', body: score, label: 'retrieved' });

    const goals = events.filter(e => e.type === 'Goal');
    sections.push({ heading: 'Goals', body: goals.length ? goals.map(g => `${g.time.elapsed}' ${g.player.name || 'Unknown'} (${g.team.name})`).join('\n') : 'No goal events recorded.', label: 'retrieved' });

    const cards = events.filter(e => e.type === 'Card');
    sections.push({ heading: 'Cards', body: cards.length ? cards.map(c => `${c.time.elapsed}' ${c.detail} — ${c.player.name || 'Unknown'}`).join('\n') : 'No cards recorded.', label: 'retrieved' });

    const subs = events.filter(e => e.type === 'subst');
    sections.push({ heading: 'Substitutions', body: subs.length ? subs.map(s => `${s.time.elapsed}' ${s.player.name || 'Unknown'}`).join('\n') : 'No substitutions recorded.', label: 'retrieved' });

    const statLine = statsList[0];
    if (statLine) {
      dataUsed.push('Team statistics');
      const map = {};
      statLine.statistics.forEach(s => { map[s.type] = s.value; });
      const fields = [
        ['Possession', 'Ball Possession'], ['Shots', 'Total Shots'], ['Shots on Target', 'Shots on Goal'],
        ['Corners', 'Corner Kicks'], ['Fouls', 'Fouls'], ['Offsides', 'Offsides']
      ];
      fields.forEach(([label, key]) => {
        const val = map[key];
        sections.push({ heading: label, body: val != null ? `${val}` : 'This information is not available in the current free data plan.', label: val != null ? 'retrieved' : 'missing' });
      });
    } else {
      missing.push('Team statistics');
      sections.push({ heading: 'Match Statistics', body: 'This information is not available in the current free data plan.', label: 'missing' });
    }

    const hg = fixture.goals?.home ?? 0, ag = fixture.goals?.away ?? 0;
    let observation;
    if (hg > ag) observation = `${fixture.teams.home.name} converted chances more effectively; ${fixture.teams.away.name} will want to review defensive transitions.`;
    else if (ag > hg) observation = `${fixture.teams.away.name} capitalized better on their chances; ${fixture.teams.home.name} should review home defensive organization.`;
    else observation = 'Both sides were evenly matched based on the final score alone.';
    sections.push({ heading: 'Simple Tactical Observations', body: observation, label: 'calculated' });
    sections.push({ heading: 'What Worked', body: 'Based on the goal timeline, review the buildup to each scored goal in the tactical board to identify the repeatable pattern.', label: 'ai' });
    sections.push({ heading: 'What Did Not Work', body: 'Review the buildup to each conceded goal for recurring positional gaps.', label: 'ai' });
    sections.push({ heading: 'Training Suggestions', body: 'Focus next training session on the phase of play (build-up, press, transition, or set piece) most involved in the goals above.', label: 'ai' });
    sections.push({ heading: 'Advanced Analysis', body: 'Advanced analysis is unavailable with the current free data.', label: 'missing' });
    missing.push('xG, heat maps, pressing intensity, player tracking');

    return { title: `Post-Match Report: ${score}`, sections, dataUsed, assumptions: ['None beyond what is stated in each section.'], missingInformation: missing, disclaimer: STANDARD_DISCLAIMER };
  },

  QUESTIONS: [
    'How can we defend this formation?', 'How can we press the opponent?', 'How can we protect a lead?',
    'How can we chase a goal?', 'What should we improve in training?', 'Which tactical plan should we use?'
  ],

  answer(question, context, userNotes) {
    let body;
    const dataUsed = ['Selected team/opponent data', 'Recent form'];
    const missing = [];
    if (userNotes) dataUsed.push('Your notes');

    switch (question) {
      case 'How can we defend this formation?':
        body = `Against ${context.opponentName}, defend in a compact block, mark central passing lanes first, and shift as a unit rather than individually chasing the ball.`; break;
      case 'How can we press the opponent?':
        body = pressingSuggestion(context); break;
      case 'How can we protect a lead?':
        body = 'Drop into a mid/low block, reduce risk in possession, target quick clearances into space rather than short buildup, and manage the clock with set-piece routines.'; break;
      case 'How can we chase a goal?':
        body = "Push fullbacks higher, commit an extra midfielder forward, and increase tempo of switches to stretch the opponent's defensive block."; break;
      case 'What should we improve in training?':
        body = "Base this on the most recent post-match report's 'What Did Not Work' section; without a selected recent match this is a generic suggestion: work on transition speed and set-piece organization.";
        missing.push('Specific recent match report'); break;
      case 'Which tactical plan should we use?':
        body = "Choose based on current context: leading late → 'Protecting a Lead'; trailing late → 'Chasing a Goal'; otherwise use 'Build-up' or 'Mid-block' depending on opponent's pressing intensity (not quantified in free data).";
        missing.push('Opponent pressing intensity (not available in free plan)'); break;
      default:
        body = 'Unrecognized question.';
    }

    if (userNotes) body += `\n\nConsidering your note: "${userNotes}"`;

    return {
      title: question, sections: [{ heading: 'Answer', body, label: 'ai' }], dataUsed,
      assumptions: ['Assumes standard footballing principles apply; no opponent-specific pressing/tracking data was used because it isn\'t available in the free plan.'],
      missingInformation: missing.length ? missing : ['None beyond standard free-plan limitations'], disclaimer: STANDARD_DISCLAIMER
    };
  }
};
