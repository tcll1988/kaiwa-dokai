# 初級中国語 宿題サイト（会話・読解）

愛知淑徳大学 初級中国語の宿題用静的サイト。GitHub Pages（main 分支）直接公开：

- 入口：<https://tcll1988.github.io/kaiwa-dokai/>
- 会話：`kaiwa/k1.html`　読解：`dokai/d1.html`
- 単語ガチャ（漢字カプセル堂）：<https://tcll1988.github.io/kaiwa-dokai/hanzi-gacha/>（`hanzi-gacha/index.html`。会話・読解 全832語の実音声＆例文カード図鑑。宿題正解やクイズでコイン獲得）
- 授業アイデアガチャ：<https://tcll1988.github.io/kaiwa-dokai/gacha/>（`gacha/index.html`。ハンドルを回すと授業案がカプセルで出る。記録はブラウザ内だけ。老师用，入口首页只在页脚留一个小链接）

不需要构建（build），也不依赖任何框架。改完 HTML／JS 推到 main，几分钟后网页自动更新。

---

## 1. 目录结构

```
index.html                 入口（会話 / 読解，以及単語ガチャ・授業アイデアガチャ）
hanzi-gacha/               ★ 单词扭蛋机＆图鉴（全28课832词・原生音频・宿题联动赚金币；旧版保留在 classic.html）
gacha/index.html           授業アイデアガチャ（独立页面，不加载共通 ui.js）
kaiwa/  dokai/             两个站点，结构完全相同
  k1.html / d1.html        课程一览（第1〜14課）
  Nk/Nk.html               课的入口（本文・単語・文法・宿題 4 张卡片）
  Nk/homework/N.xlsx       旧提出用 Excel（2026-12-22 起页面不再链接，文件保留）
  Nk/homework/kaiwa|dokai/ 该课的所有页面
      Nk-h-1.html …        本文（会話・本文を聞く）
      Nk-t1-1.html / Nk-t.html  単語
      Nk-p.html, Nk-1p.html …   文法ポイント
      Nk-l.html            宿題メニュー（問題1〜6）
      Nk-l1-1.html …       練習問題（1 页 1 小问为主）
      Nk-l-o.html          完成页（練習の結果）
      Nk-a.js              答案数据
      sound/*.mp3          音频
      images/              插图
  assets/js/player.js      ★ 共通：音频播放（本文・単語・聴き取り）
  assets/js/quiz.js        ★ 共通：练习题判分
  assets/ui/ui.css, ui.js  ★ 共通：外观（手机适配、卡片、按钮）
  assets/ui/lessons.js     课名一览 + 问题集信息（题数・题型・本文/単語/文法的页码；每个站点各一份，tools/gen_sets.py 生成）
handbook/                  两门课共用的页面布局（由 ui.js 在每页载入，会話・読解各页都用这一份，不用同步）
  common.css, common.js    上方的栏和 4 个标签、入口、课一览、课首页、文法
  reader.css, reader.js    本文（会話的气泡、読解的段落、下方播放栏）
  text/kaiwa-NN.js, dokai-NN.js  本文每个字的拼音，和每个词在音频里开始的秒数（一字ごとのピンイン、読んでいる語の表示）
  homework.css, homework.js  宿題菜单、练习题、練習の結果
  fonts/*.woff2            只含拼音声调元音（ā á ǎ à …）的小字体，保证第一声符号的位置正确（tools/make_pinyin_font.py 生成，SIL OFL 1.1）
tools/                     检查・维护脚本（Python 3，无需额外安装）
docs/content_fixes_for_teacher.md  给老师的内容修改清单（内容问题，代码没改）
docs/archive/dokai_dokai_xlsx/     旧副本 dokai/dokai/ 的 6 个 xlsx（保存用，页面不引用）
.github/workflows/check.yml  每次 push 自动检查（不影响网页发布）
```

**xlsx（旧提出用 Excel）**：2026-12-22 按老师的决定，网站上的 Excel 入口、下载按钮和提交说明全部去掉，页面不再链接任何 xlsx；文件本身没有删除。正式目录里共 **28 个**（`kaiwa/Nk/homework/N.xlsx` 14 个 + `dokai/Nk/homework/N.xlsx` 14 个，第1〜14課），
原来 main 里还有一个没被任何页面引用的旧副本目录 `dokai/dokai/`，其中 8〜13 課的 6 个 xlsx
**没有删掉，而是原样移到了** `docs/archive/dokai_dokai_xlsx/`（git 记录为 R100 改名，内容 100% 相同；
和正式版只差 OneDrive 自动写入的 GUID 元数据，详见该目录的 README）。老师确认不需要后可以删除该目录。

`kaiwa/assets/js`・`kaiwa/assets/ui/ui.css`・`ui.js` 是原本，`dokai` 下是副本。
**只改 kaiwa 那份，然后运行** `python3 tools/sync_assets.py` 复制到 dokai。

改了共通 JS/CSS 后，请把页面里对应文件的 `?v=…` 改成新的值（防止学生手机读旧缓存）。例：`20261024` → 当天第二次改就用 `20261024b`。
一次改全部页面：`python3 tools/head_meta.py --bump ui.js=20261222a ui.css=20261222a`（只写要改的文件）。
`handbook/` 里的文件自动使用 `ui.js` 的 `?v=`，所以改了 `handbook/` 也要把 `ui.js` 的值换新。
现在 `ui.js` 为 `20261224b`，`role-play.js`、`role-play.css` 为 `20261224a`，`player.js` 为 `20261222g`，`dialogue.css`、`dialogue.js` 为 `20261222f`，`ui.css` 为 `20261222d`，`lessons.js`、`quiz.js` 为 `20261210b`；扭蛋页 `gacha.js` 为 `20261222g`，`gacha.css` 为 `20261222e`，`vocab-data.js` 为 `20261210`。

所有页面的 `<head>` 开头都有两行（`tools/head_meta.py` 写入，新页面也请运行一次）：
`<meta name="robots" content="noindex">`（不让搜索引擎收录）和 favicon
（会話 = `kaiwa/assets/ui/favicon.svg` 橙色「話」，読解 = `dokai/assets/ui/favicon.svg` 天蓝色「読」，入口和扭蛋 = 根目录 `favicon.svg`）。
用 `ui.css` 或 `gacha.css` 的页面，`</head>` 前还有 4 行（同样由 `tools/head_meta.py` 写入）：
夜间模式的 1 行 `<script>/*kd-theme*/…</script>`（在显示之前给 `<html>` 加 `data-theme="dark|light"`，
和「中国語学習ポータル」共用浏览器里的 `theme` 设置，所以在门户切换夜间模式，这里也一样），
以及 Google Fonts（日文 M PLUS Rounded 1c，中文 Noto Sans SC）的 3 行。换字体时改 `tools/head_meta.py` 的 `FONTS` 再运行一次，全部页面会一起换。

---

**本文的逐字拼音和「读到哪个词」**：`handbook/text/` 里一课一个文件，一句一行，格式见 `tools/text_data.py` 开头。
`reader.js` 用它把拼音放到每个字上面，并按音频的播放位置标出正在读的词。本文页的 HTML 没有改，仍是原本。

- 改了本文页的拼音（声调、大小写）：运行 `python3 tools/text_data.py`，数据会跟着更新。
- 改了本文页的汉字：`python3 tools/text_data.py --check` 会报出是哪一句，把数据里那一句改成一样。汉字对不上的页面会自动退回「拼音另起一行」的旧显示，不会出错字。
- 换了某一句的 mp3（重新录或重新剪）：那一句的秒数要重新量（数据里每个词的第一个数）。现在的秒数是 2026-12-22 用全部 377 句本文和 839 条单词录音做语音对齐算出来的，抽 11 句、67 个词对着声谱图核对过，相差多在 0.05 秒以内（没有人听过）。

### 点词发音和文法跳转

本文页里点一个词就读这个词，点句子下面紫色的「文法」标签就跳到那条文法页，文法页上有「本文の続きへ戻る」回到原来那一句。
页面读的是 `handbook/tap/` 里一课一个的文件，由 `python3 tools/tap_data.py` 根据下面两张表生成，不要直接改。没有这个文件的课，退回只能点整句的旧显示。

- `tools/grammar_marks.tsv`：哪一句、哪几个词、对应哪条文法。**要增加、删除、改正文法标记，改这张表**，写法见 `tools/tap_data.py` 开头。`python3 tools/tap_data.py --list` 会按课列出全部标记，方便对照。
- `tools/word_sounds.tsv`：每个词用哪个录音。大多数用単語页的录音；単語页没有的 124 个词，用从句子里剪出来的 `handbook/words/*.mp3`（名字前有 `~`）。
- `tools/word_cuts.tsv`：那些剪出来的词从哪个录音的第几秒剪到第几秒。改了秒数，运行 `python3 tools/cut_words.py`（需要 ffmpeg 和 numpy）重新剪。想换成自己录的，把 mp3 放成同样的名字，「もとの録音」一栏写 `-`。
- 改了表以后运行 `python3 tools/tap_data.py`，再把 `ui.js` 的 `?v=` 换新。改了本文的汉字或拼音，`--check` 会报出缺哪个词的录音、哪条标记对不上。
- 标记是对照每课文法页的说明逐句标的；剪出来的词对着声谱图看过切口，还没有人逐个听过。

### 口語練習（会話本文，2026-12-24）

会話每个本文页右上角的「口語練習」按钮，由 `kaiwa/assets/ui/role-play.js`、`role-play.css` 做（只有会話用，読解没有）。

- **まねして言う**：听一句、说一句，录完马上接着放原声和自己的声音。
- **役割練習**：选 A 或 B，相手的话放完后轮到自己。日语提示、中文和拼音、示范录音和以前一样；录了音的话，最后可以「会話を通して聞く」，自己的部分放自己的声音。
- 不打分，也不自动判断。录音只放在页面的内存里，不保存、不上传；练习结束、回到本文或关掉页面就没有了。不录音也能把练习做完；没有麦克风或学生没允许时，页面会用日语说明，其他功能照常用。
- 原声用 `sound/` 里现有的 mp3，按学生选的速度放；自己的声音总是原速。拼音和「读到哪个词」用 `handbook/text/` 的数据，字对不上时拼音另起一行。
- 哪个场面的说话人还没定，就在那一页的 `role-play.js` 那行 `<script>` 里写 `data-roles="none"`，只出「まねして言う」。现在只有第14課场面4（最后一句标的是 B，见 `docs/content_fixes_for_teacher.md`）；改好说话人以后把 `data-roles="none"` 删掉就行。
- 麦克风只能在 https 的页面里用（GitHub Pages 是 https）；LINE 等应用里打开时可能录不了，要用 Chrome、Edge、Safari 打开。

### 录音（mp3）

- 2026-12-22 起，全部 1468 个录音左右两边的声音完全一样。教材原来的录音是两支分开的话筒录的，左右音量差很多；直接相加会发闷，所以取清楚的一边放到两边，长度和开头位置没有变。原来的文件在 git 记录里（`d3a9344`）。
- 同一天又改了 21 个：読解第9課第 1、2 句（「他会游泳」从第 1 句移到第 2 句），読解第11、13課 19 个太小声的单词调大到和别的单词差不多。都从 `d3a9344` 的原始录音做起，长度不变（第9課两句除外）；改之前的文件在 `422a41b` 里，要换回时从那里取。
- 新加或换了录音：先运行 `python3 tools/both_ears.py 文件…`（需要 ffmpeg 和 numpy），用 `python3 tools/both_ears.py --check` 可以检查全站。
- 用同样的文件名换了录音，要把 `player.js` 和 `hanzi-gacha/gacha.js` 里的 `SOUND_VER` 换成新的值，再换这两个文件的 `?v=`，不然手机可能还放旧的录音。

## 2. HTML 的写法约定

页面基本保持原来的 HTML，只有末尾加载共通脚本：

```html
<!-- kd-js:start -->
<script src="../../../assets/js/player.js?v=20261024"></script>   <!-- 本文・単語・聴き取り页 -->
<script src="../../../assets/js/quiz.js?v=20261024b"></script>     <!-- 练习题页 -->
<!-- kd-js:end -->
<!-- ui-skin:start -->
<script src="../../../assets/ui/lessons.js?v=20261024"></script>
<script src="../../../assets/ui/ui.js?v=20261128b"></script>
<!-- ui-skin:end -->
```

页面内**不要再写** `fileStart` / `doRight` 等函数（共通 JS 里已有，`tools/linkcheck.py` 会报错）。

### 2.1 本文・単語页（音频）

| 写法 | 作用 |
|---|---|
| `<lable id="9k-h-3_ch" onclick="fileStart(this.id)">` | 点一句播放 `sound/9k-h-3.mp3`（id 的 `_` 前面 = 文件名） |
| `_ch` / `_py` / `_jp` | 中文 / 拼音 / 日语 行。播放中三行一起高亮 |
| `<tr id="td_ch_3">`（本文）、`<td id="td_ch">`（単語） | 「表示選択」切换显示的单位 |
| `<select id="language_1" onchange="setViewItem(this.value)">` | 表示選択（chinese / japanese / pinyin / everything），会记住选择 |
| `<input type="button" value="全文朗読" onclick="playAllRadioList(3)">` | 从上到下按顺序全部播放（行数自动计算）；播放中按钮变「停止」 |
| `<input type="button" value="終了" onclick="myrefresh()">` | 停止 |

全文朗读的顺序 = 页面里 `id$="_ch"` 句子的出现顺序。想改顺序时在按钮上加
`data-playlist="9k-h-1 9k-h-3 9k-h-2"`。音频找不到时显示「音声を読み込めませんでした」并跳到下一句。

最小模板（本文）：

```html
<table id="title" align="center"><tr>
  <td><lable>表示選択</lable></td>
  <td><select id="language_1" onchange="setViewItem(this.value)">
    <option value="chinese" selected>中国語</option><option value="japanese">中国語+日本語</option>
    <option value="pinyin">中国語+ピンイン</option><option value="everything">全部</option></select></td>
  <td><input type="button" value="全文朗読" onclick="playAllRadioList(3)"/></td>
  <td><input type="button" value="終了" onclick="myrefresh()"/></td>
  <td><a href="../../9k.html">戻る</a></td>
</tr></table>
<table align="center">
  <tr id="td_ch_1"><td><lable id="9k-h-1_ch" onclick="fileStart(this.id)">A:山田，你在干什么呢？</lable></td></tr>
  <tr id="td_py_1" style="display:none"><td><lable id="9k-h-1_py" onclick="fileStart(this.id)">Shāntián, nǐ zài gàn shénme ne?</lable></td></tr>
  <tr id="td_jp_1" style="display:none"><td><lable id="9k-h-1_jp" onclick="fileStart(this.id)">（日本語訳）</lable></td></tr>
</table>
<audio id="audiolocal"></audio>
```

### 2.2 练习题页

```html
<script type="text/javascript" src="9k-a.js?v=20261024"></script>   <!-- 答案 -->
…
<select id="1_3"> <option value="0" selected>&nbsp;</option> <option value="A">A</option> … </select>
<label id="1_3_R"></label>
<input type="button" value="確認" onclick="doRight(1,3)">
```

- `doRight(大問, 小問)`：答题栏 `id="大問_小問"`，结果栏 `id="大問_小問_R"`。
- 一题多个空：`id="4_2_1"`, `id="4_2_2"` …，答案写成 `"2#B@原文"`（`@` 分隔）。每个空分别显示 〇/× 的框色。
- 听力题的「再生」按钮：`onclick="doFilePlay('3k-l5-5.mp3')"`（播放 `sound/3k-l5-5.mp3`）。

**答案数据 `Nk-a.js`**：

```js
var answerFirstArr  = ["1#A","2#D","3#C"];          // 大問題1："小問#答案"
var answerFourthArr = ["1#B@咱们一起去打网球，好不好？"]; // 多个空用 @ 分隔
var answerArray = [answerFirstArr, answerSecondArr, …]; // 第 n 个 = 大問題 n
```

**判分规则**（`assets/js/quiz.js` 开头可调整）：

| 设置 | 默认 | 含义 |
|---|---|---|
| `SHOW_ANSWER_AFTER` | `2` | 第 1 次答错显示「×　もう一度」，第 2 次才显示正确答案。改成 `1` = 原来的立即显示（原网站：答错 1 次就显示正确答案）。翻译题不受此设置影响，仍和原网站一样第 1 次就显示答案 |
| `LENIENT_TEXT` | `true` | 填空题只忽略空格（含全角）和全角/半角的差别；**标点要一致**（原网站是完全一致，也区分标点）。`false` = 完全一致 |

- **数字式拼音**（答案如 `ha3o`、`le3ngre4`）：先按音节切开，再比较每个音节的声调。声调数字写在本音节里哪儿都算对
  （`ha3o` = `hao3` = `hǎo`，不分大小写），写到别的音节就判 ×（答案 `di4di`，写 `didi4` 判 ×）。这类输入框显示「例：ba4」。
  测试：`node tools/grading_test.js`（所有答案原样都判〇、声调移到别的音节都判 ×、标点不同判 ×）。
- **翻译题**（题目里有「〜に訳しなさい」，答案是日语句子或中文译文；kaiwa 1k–7k 的 l4/l5 共 70 题）：
  判分和原网站相同——和答案一致才是「〇」，不一致就马上判 × 并显示正确答案（标为「×　模範解答」，不出「×　もう一度」）。
  学生**不能**自己打〇（原网站也不能）。另有「模範解答を見る」按钮，可以不作答直接看答案
  （原网站随便输入后按「確認」也会显示答案，效果相同）。
- 输入框自动关闭手机的首字母大写・自动更正・联想（autocapitalize/autocorrect/spellcheck/autocomplete=off）。

未作答时显示「未回答です」（不计入次数）。答对的小问记录在学生自己的手机/浏览器里（localStorage），
宿題メニュー显示「3/5」，问题页上方显示「問題1（2/5）」和进度条。不会上传到任何地方。

> 注意：这是静态网站，`Nk-a.js` 的答案任何人都能看到，无法真正隐藏。

---

## 3. 添加新的一课

```bash
python3 tools/new_lesson.py kaiwa 14k 15k --title "第15課 ○○○"
```

以第14課为模板复制出 `15k/`（不复制 mp3・xlsx），把文件名和内容里的 `14k`→`15k`、`第14課`→`第15課` 改好，
建立空的 `sound/` 文件夹，把课名加到 `lessons.js`，更新问题集信息，最后跑一次 linkcheck
（缺少的 mp3 = 接下来要放的音频）。之后：

1. 改写本文・単語・問題的文字和 `15k-a.js` 的答案
2. 把音频放进 `sound/`（文件名 = 句子 id 的 `_` 前面部分）
3. 在 `kaiwa/k1.html` 加上 `15k/15k.html` 的链接
4. 跑下面的检查，全部 0 错误再 push

增减了练习题页面、或改了某个问题集第 1 页的指示文时，运行 `python3 tools/gen_sets.py`，再运行 `python3 tools/sync_assets.py`。
它会更新 `lessons.js` 的题数（`sets`）、宿題菜单上的题型（`kinds`，根据第 1 页指示文里的关键词判断，规则在 `gen_sets.py` 开头的 `KIND_RULES`）、
本文・単語・文法的页码（`pages`，用于「本文 1 2 3 4」翻页和「次は 単語 へ」），以及 `kaiwa/assets/ui/ui.js` 里 `/*KD-TOTALS*/` 的总题数（入口页的「進捗 24 / 462 問」）。

---

## 4. 检查工具

| 命令 | 检查内容 |
|---|---|
| `python3 tools/linkcheck.py --strict` | 链接・图片・音频是否存在，句子 id → mp3，页面是否加载共通 JS，有没有残留旧的内联代码，没被用到的 mp3 |
| `python3 tools/navcheck.py --strict` | 前へ／次へ 是否互相对应、有没有跳到别的课 |
| `python3 tools/quizcheck.py --strict` | 每个「確認」：答案存在、答题栏・结果栏存在、空的个数=答案个数、选择题答案在选项里 |
| `node tools/grading_test.js` | 判分规则：所有答案原样判〇；数字拼音声调写到别的音节判 ×（didi4 ≠ di4di）；标点不同判 ×，空格・全半角不同判〇 |
| `python3 tools/gen_sets.py --check` | 题数・题型・页码（lessons.js）和 ui.js 的总题数是否最新 |
| `python3 tools/sync_assets.py --check` | kaiwa 和 dokai 的共通文件是否一致 |
| `python3 tools/verify_text.py main` | 和 main 比较，所有页面「看得见的文字」有没有变化（改代码时确认没动到内容） |
| `python3 tools/head_meta.py --check` | 所有页面都有 noindex 和 favicon 的两行 |
| `python3 tools/browser_test.py` | （可选，需要 Playwright）用浏览器打开全部页面：JS 错误、全文朗读顺序、判分（含翻译题答错 → 模範解答）、375px 手机宽度、文字对比度（4.5 以上，大字 3 以上）、按钮・输入栏高度 40px 以上；另外报告第一个「確認」是否在打开后的第一屏（参考值，不算错误）。`--theme dark` 用夜间模式检查（对比度等），`--theme light` 用白天检查。有问题时结束代码为 1。`--chrome /usr/bin/google-chrome` 可指定浏览器。`known_missing.txt` 里的缺失页面不算 404（ui.js 会先确认链接是否存在，不存在就把按钮改成「準備中」） |

`tools/known_missing.txt`：已知缺失的文件（OneDrive 下载失败等）。列在这里的不算错误；补上文件后把那一行删掉。

push 后 GitHub 的「Actions」页会自动跑前 5 项检查（`.github/workflows/check.yml`）。
检查失败也**不会**阻止网页发布，只是提醒。

`tools/migrations/` 是 2026-10 大整理时用过的一次性脚本和修正记录（`m20261024_fixes.json`），平时不用。

---

## 5. 界面的几个说明（2026-12 改版）

- **彩色学习卡**：白底，圆角大色块，一种内容一种颜色。学生看颜色就知道自己在哪里。
  本文 = 蓝，単語 = 黄，文法 = 紫，宿題 = 粉；课程的颜色是 会話 = 橙，読解 = 天蓝。**绿色只表示正解，红色只表示答错**，别的地方不用这两种颜色。
  日文用圆体 M PLUS Rounded 1c，中文（课名、本文、单词、例句）用简体字的黑体 Noto Sans SC。日文说明里夹的中文用 `lang="zh-CN"` 标出来，避免和日本汉字的字形混在一起。
  按钮下面有一条深色的边，按下去会动；圆角只有 4 种（输入框 12px、按钮 18px、卡片 22px、圆形）。图标统一用线条图标，不用 emoji（扭蛋页除外）。
- **夜间模式**：每页右上的月亮／太阳按钮。第一次打开时跟随手机・电脑的设置，之后记住学生的选择（门户也一样）。
  颜色和圆角都写在 `ui.css` 开头的变量里（`:root` = 白天，`:root[data-theme="dark"]` = 夜间；`--c-text` 本文、`--c-word` 単語、`--c-gram` 文法、`--c-task` 宿題、`--c-talk` 会話、`--c-read` 読解），改颜色只改那里，`handbook/`、`dialogue.css`、`role-play.css` 会跟着变。
  扭蛋页的颜色在 `hanzi-gacha/gacha.css` 开头，同样分白天和夜间。
- **入口页**背景有慢慢往上飘的淡淡汉字（和门户相同；系统设置为「减少动态效果」或省流量时不显示）。

- **手机上方**：第 1 行 = 返回・课程名和课・夜间按钮・菜单（扭蛋、復習ノート、トップ、切换会話・読解、选课）；第 2 行 = 本文 単語 文法 宿題 四个彩色标签，本文页也有。共约 105px；横着拿手机时标签收进菜单。
- **本文・単語**：上方有「本文 1 2 3 4」「単語 1 2 3　補充単語 1 2」的页码；每个部分最后一页有「次は 単語 へ →」之类的提示。
  手机上「速度・リピート・シャドー」收在「設定」里。単語页第一次打开显示「全部」（单词・拼音・意思），之后记住学生自己的选择（和本文分开记）。
- **本文里汉字之间多余的空格**（如「你在 干什么」「现在　不行」）只在显示时合并，HTML 文件不改。读解练习题里的长短文也一样，并放进可滚动的框里。
- **练习题**：题号和题目在同一块粉色底里，选项是一张张可以点的卡片，排序题的词也分成小卡片。选择题的选项变成大按钮（原来的下拉菜单还在页面里，只是隐藏，用来判分）；文中下线处显示「（ B ）」。确认后，选错的选项变红 ×，第 2 次答错时正确选项变绿 ✓。
  语群（A要 B想 C了…）分成一张张卡片，点卡片就填进当前（或第一个空的）下线。听力题的「再生」旁边有「速度 1× / 0.75×」。
  翻译题答错时显示「模範解答と比べてみよう」（判分规则不变）。全部答对后「次の問題」按钮会突出显示，必要时在结果下面再出一个。
- **宿題菜单**：每个问题集下面显示题型（如「並べ替え（番号で入力）」），左边的方框全部答对后变成 ✓。最后一题之后的「結果を見る」打开「練習の結果」页：正解数、还没答对的问题、单词扭蛋。
- **入口页**：有「使い方」3 步说明，并说明进度只保存在这台设备的浏览器里。完成页和宿題菜单也写明正解数不会发给老师。
