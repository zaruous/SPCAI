/**
 * Nelson Rules Engine
 * 넬슨 룰 기반 이상 감지 엔진
 *
 * Rule 1: 1 point > 3σ (UCL/LCL 이탈)
 * Rule 2: 9 consecutive points on same side of mean
 * Rule 3: 6 consecutive points trending up or down
 * Rule 4: 14 alternating up-down points
 * Rule 5: 2 of 3 points > 2σ on same side
 * Rule 6: 4 of 5 points > 1σ on same side
 * Rule 7: 15 consecutive points within 1σ (stratification)
 * Rule 8: 8 consecutive points outside 1σ on both sides (mixture)
 */

function checkNelsonRules(history, ucl, lcl, mean) {
  const violations = [];
  const n = history.length;

  if (n === 0) return violations;

  const sigma = (ucl - mean) / 3;
  const latest = history[n - 1];

  // Rule 1: 최신 점이 UCL/LCL 이탈
  if (latest > ucl) {
    violations.push({
      rule: 1,
      description: 'UCL 상한 초과',
      severity: 'critical',
      value: latest,
      limit: ucl,
    });
  } else if (latest < lcl) {
    violations.push({
      rule: 1,
      description: 'LCL 하한 이탈',
      severity: 'critical',
      value: latest,
      limit: lcl,
    });
  }

  if (n >= 9) {
    const last9 = history.slice(-9);
    const allAbove = last9.every((v) => v > mean);
    const allBelow = last9.every((v) => v < mean);
    if (allAbove || allBelow) {
      violations.push({
        rule: 2,
        description: `중심선 ${allAbove ? '상방' : '하방'} 연속 9점`,
        severity: 'warning',
        value: latest,
      });
    }
  }

  if (n >= 6) {
    const last6 = history.slice(-6);
    let ascending = true;
    let descending = true;
    for (let i = 1; i < last6.length; i++) {
      if (last6[i] <= last6[i - 1]) ascending = false;
      if (last6[i] >= last6[i - 1]) descending = false;
    }
    if (ascending || descending) {
      violations.push({
        rule: 3,
        description: `연속 6점 단조 ${ascending ? '증가' : '감소'} 트렌드`,
        severity: 'warning',
        value: latest,
      });
    }
  }

  if (n >= 3) {
    const last3 = history.slice(-3);
    const abovePlus2sigma = last3.filter((v) => v > mean + 2 * sigma).length;
    const belowMinus2sigma = last3.filter((v) => v < mean - 2 * sigma).length;
    if (abovePlus2sigma >= 2 || belowMinus2sigma >= 2) {
      violations.push({
        rule: 5,
        description: '3점 중 2점이 2σ 초과 (동일 방향)',
        severity: 'warning',
        value: latest,
      });
    }
  }

  return violations;
}

module.exports = { checkNelsonRules };
