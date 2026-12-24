"""MAZEHOLD probability page layout for doubleupstudio.com.

The game repository generates one long odds page (tools/qa/probability_page.py ->
docs/probability/<version>/probability_{ko,en}.html). This script puts the same
content in a phone-friendly order, between the BEGIN/END "probability body" markers:

  title + price -> summary (grade bars, guarantee, pity, Free x10)
  -> ruby odds by grade (folded) -> Free x10 odds by grade (folded)
  -> guarantee and pity rules -> change history (#history)

No number is typed here: every percentage comes from the generated file, and the
script stops if any table cell, rule or history row would be lost or changed.

Usage (from the site repo root):
  python -I -X utf8 tools/build_mazehold_odds.py "D:/_Vibe_Coding/_TowerDefense_01/docs/probability/1.4.0"

Before running it for a new version: the change history in the generated file must
hold every older row too (never drop rows that are already published).
"""
import os
import re
import sys

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = {'ko': 'games/mazehold/probability/index.html', 'en': 'games/mazehold/probability/en/index.html'}
GRADES = ['basic', 'rare', 'superRare', 'hero', 'god']  # order of the rows in the generated tables
BEGIN, END = '<!-- BEGIN probability body', '<!-- END probability body -->'
WORDS = {
    'ko': {'sum': '한눈에 보기', 'paid': '타워별 확률 (루비 뽑기)', 'count': '타워 {0}종', 'tap': '등급을 누르면 타워별 확률이 펼쳐집니다.',
           'ten': ('10회 뽑기', '슈퍼레어 이상 1장 보장'),
           'pity': ('신 없이 300번째', '신 확정 — 아직 가지지 않은 신 중에서 직접 고름'),
           'free': ('무료 10회(광고)', '{0} · 영웅과 신은 나오지 않고, 보장도 없음')},
    'en': {'sum': 'At a glance', 'paid': 'Odds by tower (ruby draws)', 'count': '{0} towers', 'tap': 'Tap a grade to see the odds of each tower.',
           'ten': ('10 draws', 'at least one Super Rare or better, guaranteed'),
           'pity': ('Draw #300 without a Divine', "a guaranteed Divine — pick one you don't have yet"),
           'free': ('Free x10 (ads)', '{0} · no Hero or Divine, no guarantee')},
}


def cells(s):
    return re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', s, re.S)


def parse_table(tbl):
    """-> (header cells, [(grade name, grade odds, [(tower, odds)])])"""
    grades = []
    for row in re.findall(r'<tr>(.*?)</tr>', tbl, re.S)[1:]:
        c = cells(row)
        if len(c) == 4:
            grades.append((c[0], c[1], [(c[2], c[3])]))
        else:
            grades[-1][2].append((c[0], c[1]))
    return cells(tbl)[:4], grades


def folds(tbl, W):
    head, grades = parse_table(tbl)
    out = []
    for key, (name, pct, towers) in zip(GRADES, grades):
        rows = '\n'.join(f'<tr><td>{t}</td><td>{p}</td></tr>' for t, p in towers)
        out.append(f'''<details class="fold g-{key}">
<summary><b>{name} {pct}</b><span>{W['count'].format(len(towers))}</span></summary>
<div class="fold__body"><table class="odds">
<thead><tr><th>{head[2]}</th><th>{head[3]}</th></tr></thead><tbody>
{rows}
</tbody></table></div>
</details>''')
    return '\n'.join(out)


def layout(src, lang):
    W = WORDS[lang]
    src = src.replace('<div class="doc__scroll">', '').replace('</table></div>', '</table>')
    m = re.search(r'(<h1>.*?</h1>\s*(?:<p>.*?</p>\s*)+)(<table class="odds">.*?</table>)\s*<h2>(.*?)</h2>\s*((?:<p>.*?</p>\s*)+)(<table class="odds">.*?</table>)\s*'
                  r'<h2>(.*?)</h2>\s*(<ul>.*?</ul>)\s*<h2>(.*?)</h2>\s*(<table class="history">.*?</table>)', src, re.S)
    assert m, 'the generated page has a new shape — update this script'
    intro, paid, free_h, free_p, free, rules_h, rules, hist_h, hist = m.groups()
    _, pg = parse_table(paid)
    _, fg = parse_table(free)
    bars = '\n'.join(f'<li class="g-{k}"><b>{n}</b><i style="--p:{p}"></i><span>{p}</span></li>' for k, (n, p, _) in zip(GRADES, pg))
    free_line = W['free'][1].format(' · '.join(f'{n} {p}' for n, p, _ in fg))
    out = f'''{intro.strip()}
<h2>{W['sum']}</h2>
<ul class="odds-bars">
{bars}
</ul>
<ul>
<li><strong>{W['ten'][0]}</strong> — {W['ten'][1]}</li>
<li><strong>{W['pity'][0]}</strong> — {W['pity'][1]}</li>
<li><strong>{W['free'][0]}</strong> — {free_line}</li>
</ul>
<h2>{W['paid']}</h2>
<p>{W['tap']}</p>
{folds(paid, W)}
<h2>{free_h}</h2>
{free_p.strip()}
{folds(free, W)}
<h2>{rules_h}</h2>
{rules}
<h2 id="history">{hist_h}</h2>
<div class="doc__scroll">{hist}</div>'''
    # nothing may be lost: rebuild the flat list of odds from the new markup and compare
    want = [(n, p, t) for _, g in (parse_table(paid), parse_table(free)) for n, p, t in g]
    got = []
    for summ, body in re.findall(r'<summary><b>(.*?)</b>.*?<tbody>(.*?)</tbody>', out, re.S):
        name, pct = summ.rsplit(' ', 1)
        got.append((name, pct, re.findall(r'<tr><td>(.*?)</td><td>(.*?)</td></tr>', body)))
    assert want == got, 'odds changed while re-ordering'
    assert rules in out and hist in out
    return out


def main():
    for lang, rel in PAGES.items():
        src = open(os.path.join(sys.argv[1], f'probability_{lang}.html'), encoding='utf-8').read().replace('\r\n', '\n')
        path = os.path.join(SITE, rel)
        raw = open(path, encoding='utf-8', newline='').read()
        page = raw.replace('\r\n', '\n')
        a = page.index('\n', page.index(BEGIN)) + 1
        b = page.index(END)
        old_rows = re.findall(r'<tr><td>\d{4}-\d\d-\d\d</td>.*?</tr>', page[a:b])
        new = layout(src, lang)
        lost = [r for r in old_rows if r not in new]
        assert not lost, f'{lang}: published history rows missing or reworded: {lost}'
        page = page[:a] + new + '\n' + page[b:]
        open(path, 'w', encoding='utf-8', newline='').write(page.replace('\n', '\r\n') if '\r\n' in raw else page)
        print(rel, 'ok', len(old_rows), 'history rows')


if __name__ == '__main__':
    main()
