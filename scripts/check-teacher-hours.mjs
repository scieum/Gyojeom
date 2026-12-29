// 시간표 > 전체 시수: 1·2학기 교과별 시수, 사회·과학 세부 과목, 교양 합계, 교사 수로 나눈 평균, 공강 넣기 (사용자 2026-12-29, 피그마 '전체 시수' 시안)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import { launch, newWork, go } from './check-helpers.mjs';

// year학년도 3개 학년 8학급. 1학년 공통, 2·3학년 학교 지정 + 선택 그룹(분반 만들기 전), 2학년 1학기 공강 2칸·3학년 1학기 공강 1칸
export const STAFF = { 국어: 5, 수학: 5, 영어: 5, '사회(역사/도덕 포함)|역사': 2, '사회(역사/도덕 포함)|지리': 1, '사회(역사/도덕 포함)|일반사회': 2, '사회(역사/도덕 포함)|윤리': 1,
  '과학|물리': 1, '과학|화학': 2, '과학|생명과학': 2, '과학|지구과학': 1, 체육: 3, 예술: 1, 교양: 1, '제2외국어/한문': 1, '기술·가정/정보': 1 }; // 34명

export function hoursFixture(dir, year, staff = null) {
  if (staff) fs.writeFileSync(path.join(dir, `${year}학년도_시간표.gyojeom`), JSON.stringify({ format: 'gyojeom-timetable', version: 1, school_year: year, staff }));
  const at = (i, n) => Object.assign([0, 0, 0, 0, 0, 0], { [i]: n });
  const both = (i, n) => Object.assign([0, 0, 0, 0, 0, 0], { [i]: n, [i + 1]: n });
  const cur = (entry, school, groups = []) => fs.writeFileSync(path.join(dir, `${entry}학년도_입학_편제표.gyojeom`), JSON.stringify({
    format: 'gyojeom-curriculum', version: 1, entry_year: entry, classes: 8, cca: [],
    groups: groups.map(([name, sem]) => ({ name, sem, min: 2, max: 2, credits: 8 })),
    subjects: [...school.map(([category, name, sems]) => ({ area: '학교지정', category, name, sems, credit: sems.reduce((a, n) => a + n, 0) })),
      ...groups.flatMap(([group, , list]) => list.map(([category, name, classes]) => ({ area: '학생선택', group, category, name, credit: 4, sems: at(0, 0), classes })))]
      .map((x, i) => ({ id: i + 1, type: '일반선택', note: '', ...x })),
  }));
  const S = '사회(역사/도덕 포함)', K = '과학';
  cur(year, [['국어', '공통국어1', at(0, 4)], ['국어', '공통국어2', at(1, 4)], ['수학', '공통수학1', at(0, 4)], ['수학', '공통수학2', at(1, 4)],
    ['영어', '공통영어1', at(0, 4)], ['영어', '공통영어2', at(1, 4)], [S, '한국사1', at(0, 3)], [S, '한국사2', at(1, 3)], [S, '통합사회1', at(0, 4)], [S, '통합사회2', at(1, 4)],
    [K, '통합과학1', at(0, 4)], [K, '통합과학2', at(1, 4)], [K, '과학탐구실험1', at(0, 1)], [K, '과학탐구실험2', at(1, 1)], ['체육', '체육1', at(0, 2)], ['체육', '체육2', at(1, 2)],
    ['예술', '음악', at(0, 2)], ['예술', '미술', at(1, 2)], ['기술·가정/정보', '정보', at(0, 2)], ['기술·가정/정보', '기술·가정', at(1, 2)], ['교양', '진로와 직업', both(0, 1)]]);
  cur(year - 1, [['국어', '문학', at(2, 4)], ['국어', '독서와 작문', at(3, 4)], ['수학', '대수', at(2, 4)], ['수학', '미적분Ⅰ', at(3, 4)], ['영어', '영어Ⅰ', at(2, 4)], ['영어', '영어Ⅱ', at(3, 4)],
    ['체육', '운동과 건강', both(2, 2)], ['교양', '인간과 철학', both(2, 1)]],
  [['2-1 A그룹', 2, [[K, '물리학', 4], [K, '화학', 4], [K, '생명과학', 4], [S, '세계사', 2], [S, '사회와 문화', 2]]],
    ['2-2 B그룹', 3, [[K, '역학과 에너지', 3], [K, '물질과 에너지', 3], [K, '세포와 물질대사', 4], [S, '정치', 3], [S, '윤리와 사상', 3]]]]);
  cur(year - 2, [['국어', '화법과 언어', at(4, 4)], ['수학', '확률과 통계', at(4, 4)], ['영어', '영어 독해와 작문', at(5, 4)], ['체육', '스포츠 생활1', both(4, 2)], ['교양', '논술', both(4, 1)]],
  [['3-1 C그룹', 4, [[K, '지구과학', 3], [K, '생물의 유전', 3], [S, '법과 사회', 3], [S, '경제', 3], ['제2외국어/한문', '일본어', 4]]],
    ['3-2 D그룹', 5, [[K, '지구시스템과학', 3], [K, '화학 반응의 세계', 3], [K, '기후변화와 환경생태', 2], [S, '여행지리', 3], [S, '사회문제 탐구', 3], ['제2외국어/한문', '중국어', 4]]]]);
  // 학년 작업 파일이 있으면(앱이 만든 것) 공강 칸만 더한다
  const doc = (grade, fixed) => {
    const file = path.join(dir, `${year}학년도_${grade}학년.gyojeom`);
    const base = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { format: 'gyojeom-work', version: 1, work: { school_year: year, grade }, subject: [], section: [], block_group: [] };
    fs.writeFileSync(file, JSON.stringify({ ...base, weekFixed: fixed }));
  };
  doc(2, { 2: { 5: 2, 12: 2 } }); // 2학년 1학기 공강 2칸
  doc(3, { 4: { 6: 2 } }); // 3학년 1학기 공강 1칸
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const ctx = await launch('teacher-hours');
  const { page, tmp } = ctx;
  page.setDefaultTimeout(8000);
  try {
    const work = await newWork(ctx, '2031', '2');
    hoursFixture(path.dirname(work), 2031);
    await go(page, '#/timetable');
    await page.click('[data-pick="전체"]');
    await page.locator('#tt-hours').waitFor();
    const table = await page.innerText('#tt-hours');
    // 사회·과학은 세부 교과별 (공통 = 통합사회·통합과학·과학탐구실험, 과학 융합선택은 '융합 (누구나)'), 교양은 합계만
    assert.match(table, /사회\s*96\s*104\s*공통\s*함께\s*32\s*32\s*역사\s*32\s*24\s*지리\s*12\s*일반사회\s*32\s*24\s*윤리\s*12/);
    assert.match(table, /과학\s*112\s*112\s*공통\s*함께\s*40\s*40\s*물리\s*16\s*12[\s\S]*융합 \(누구나\)\s*함께\s*8/);
    assert.match(table, /교양\s*24\s*24\s*제2외국어/);
    assert.match(table, /합계\s*584\s*560/);
    assert.ok(!table.includes('한국사1')); // 과목은 세부 교과를 펼쳐야 보인다
    assert.match(await page.innerText('#tt-avg'), /교과마다 교사 수를 넣어 주세요/);
    // 교과(사회·과학은 세부 교과)마다 교사 수 → 평균
    for (const [key, n] of Object.entries(STAFF)) {
      const box = page.locator(`[data-staff="${key}"]`);
      await box.fill(String(n));
      await box.press('Tab');
      await page.waitForFunction(([k, x]) => document.querySelector(`[data-staff="${k}"]`)?.value === x, [key, String(n)]);
    }
    await page.locator('.tt-staff >> text=교사 34명').waitFor();
    assert.match(await page.innerText('#tt-avg'), /1학기 교사 1명 평균\s*17\.2\s*시간\s*수업 584시간 ÷ 34명[\s\S]*2학기 교사 1명 평균\s*16\.5\s*시간\s*수업 560시간 ÷ 34명/);
    const t2 = await page.innerText('#tt-hours');
    assert.match(t2, /국어\s*96\s*19\.2\s*64\s*12\.8/);
    assert.match(t2, /사회\s*6\s*96\s*16\.0\s*104\s*17\.3\s*공통\s*함께\s*32\s*32\s*역사\s*32\s*21\.3\s*24\s*17\.3/);
    assert.match(t2, /과학\s*6\s*112\s*18\.7\s*112\s*18\.7/);
    assert.match(t2, /합계\s*34\s*584\s*560\s*학기별 1인 평균\s*17\.2\s*16\.5/);
    await page.click('[data-strand="사회(역사/도덕 포함)|역사"]');
    await page.locator('#tt-hours >> text=한국사1').waitFor();
    // 공강 넣기
    await page.check('#tt-gap');
    await page.locator('#tt-hours >> text=반별 감독').waitFor();
    assert.match(await page.innerText('#tt-avg'), /17\.9\s*시간\s*수업 584 \+ 공강 24시간 ÷ 34명/);
    assert.match(await page.innerText('#tt-hours'), /합계\s*34\s*608\s*560\s*학기별 1인 평균\s*17\.9\s*16\.5/);
    await page.locator('#tt-term-averages').scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(tmp,'averages.png')});
    // 다른 탭에 다녀와도 교사 수가 남는다 (학년도 시간표 파일)
    await go(page, '#/timetable/rules');
    await go(page, '#/timetable');
    await page.click('[data-pick="전체"]');
    await page.locator('.tt-staff >> text=교사 34명').waitFor();
    const year = JSON.parse(fs.readFileSync(path.join(path.dirname(work), '2031학년도_시간표.gyojeom'), 'utf8'));
    assert.deepEqual(year.staff, STAFF);
    await page.screenshot({ path: path.join(tmp, 'teacher-hours.png') });
    console.log('전체 시수 · 교과별 교사 수 · 평균 통과', path.join(tmp, 'teacher-hours.png'));
  } finally {
    await ctx.app.close();
  }
}
