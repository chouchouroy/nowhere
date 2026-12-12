import { readFileSync, writeFileSync } from "node:fs";

const lines = readFileSync(new URL('../../poc/phase1b/013sf/SCRIPT-013SF.ko.md', import.meta.url), 'utf8').split(/\r?\n/);
const source = (line) => lines[line - 1].trim();
const assignments = (text) => Object.fromEntries([...text.matchAll(/\{(\w+)=([\w]+)\}/g)].map(match => [match[1], match[2]]));
const plain = (text) => text.replace(/\s*\{\w+=\w+\}/g, "").replace(/\*\*/g, "");
const range = (a, b, n) => n >= a && n <= b;
const skipped = [[149, 150], [160, 161], [166, 177], [192, 228], [230,230], [232,232], [234,240], [436, 445], [624, 637], [1032, 1037], [1198, 1199], [1204, 1215], [1237, 1238], [1248, 1272], [1351, 1392]];
const keys = {
    119: "zip", 128: "notice", 144: "unfold", 150: "child-name", 160: "role", 166: "drawing", 194: "homework",
    303: "door-notices", 311: "door", 318: "timer-1", 319: "timer-2", 321: "timer-3", 322: "timer-4", 336: "send",
    410: "messages", 413: "shop-pictures", 416: "album-middle", 418: "album-last", 435: "wall", 450: "glass-found",
    461: "glass-missed", 482: "timer-again", 498: "focus-studio", 509: "shutter-maker", 515: "shutter-still",
    522: "shutter-second", 530: "shutter-sound", 538: "shutter-name", 542: "portrait", 590: "pickup",
    603: "envelope", 604: "print", 624: "answer", 661: "zoom", 693: "focus-memory", 714: "imagine-call",
    726: "memory-shutter", 730: "reverse", 771: "return", 775: "reflection", 779: "flip-print", 790: "back-line",
    801: "peek", 819: "morning", 835: "frame", 844: "reply", 890: "camera-front", 913: "family-shutter",
    943: "late", 959: "late-frame", 986: "submit", 998: "single-print", 1032: "hall-explore", 1067: "exhibition",
    1098: "lift", 1120: "quiet-paper", 1121: "drop-paper", 1129: "hand-phone", 1146: "quiet-call", 1150: "child-shutter",
    1154: "back-to-adult", 1199: "child-took", 1208: "skip-child-took", 1238: "childhood", 1247: "skip-childhood",
    1278: "childhood-reverse", 1298: "lower-camera", 1307: "quiet-childhood", 1308: "childhood-return",
    1326: "pair", 1401: "kitchen", 1410: "last-phone", 1416: "lower-after-shot", 1421: "lower-phone", 1423: "quiet-kitchen",
};
const editorial = {
    128: { kind: "document", text: lines.slice(127, 140).map(line => line.replace(/^> ?/, "").replace(/\*\*/g, "")).join("\n") },
    150: { kind: "input", text: "그림에 적힌 이름" }, 160: { kind: "input", text: "그림 속 글씨" }, 166: { kind: "explore", text: "그림 살펴보기" },
    194: { kind: "picker", text: "숙제에 낼 사진을 고릅니다." },
    303: { kind: "document", text: [303, 304, 305, 307].map(n => source(n).slice(2)).join("\n") },
    450: { kind: "action", text: "유리창 확대" }, 461: { kind: "action", text: "유리창 확대" }, 482: { kind: "cut", text: "" },
    522: { kind: "action", text: "셔터 누르기" }, 542: { kind: "action", text: "찍힌 사진 보기" },
    590: { kind: "cut", text: "" }, 624: { kind: "choice", text: "{{호칭}}는?" },
    714: { kind: "choice", text: "다시 그려 본다면" }, 726: { kind: "cut", text: "" }, 775: { kind: "cut", text: "" },
    790: { kind: "input", text: "이름 아래 한 줄" }, 819: { kind: "cut", text: "" }, 890: { kind: "cut", text: "" },
    913: { kind: "cut", text: "" }, 943: { kind: "cut", text: "" }, 959: { kind: "action", text: "유리문 너머 액자 보기" },
    986: { kind: "action", text: "봉투에서 사진 꺼내기" }, 998: { kind: "action", text: "사진 건네기" },
    1032: { kind: "explore", text: "복도 둘러보기" }, 1120: { kind: "cut", text: "" }, 1146: { kind: "cut", text: "" },
    1154: { kind: "cut", text: "" }, 1199: { kind: "picker", text: "{{아이}}가 찍은 사진을 찾아봅니다. 없거나 못 찾아도 괜찮아요." },
    1208: { kind: "slot-skip", text: "" }, 1238: { kind: "picker", text: "어릴 적 사진을 한 장 골라 주세요." },
    1247: { kind: "slot-skip", text: "" }, 1307: { kind: "cut", text: "" }, 1326: { kind: "cut", text: "" },
    1401: { kind: "cut", text: "" }, 1410: { kind: "choice", text: "" }, 1423: { kind: "cut", text: "" },
};
const conditionFix = {
    616: "hw=together", 687: "photo.date", 721: "face!=lensSmile", 754: "hw=together&shooter!=self",
    942: "book=unsure", 1190: "", 1216: "ct=me", 1218: "hasChildDate=yes", 1232: "perspective=GEN", 1244: "perspective=P",
    1274: "childhood=bound", 1283: "certainty=sure&shooter2=father·mother·family",
    1292: "shooter2=unknown·undisclosed", 1313: "hw=byMe&certainty=sure&shooter2!=studio",
    1322: "hw=together·byOther", 1330: "childhood=elsewhere", 1341: "childhood=skip·",
    1156: "callSource=memory&call!=wait", 1159: "call=wait|callSource=imagined",
};
function compile() {
    const pages = [];
    const conditions = [];
    let branch = {};
    let options;
    let scene = "S1";
    for (let n = 110; n < 1451; n++) {
        const raw = lines[n - 1];
        const line = raw.trim();
        if (range(1274, 1350, n) && n === 1274)
            conditions.push("childhood=bound");
        if (n === 1329)
            conditions.pop();
        const heading = /^## (S\d[A-Z]?) ·/.exec(line);
        if (heading) {
            scene = heading[1];
            conditions.length = 0;
        }
        if (n === 942)
            scene = "S5B";
        if (n === 1274)
            scene = "S8-G";
        if (n === 1330)
            scene = "S8-E";
        if (n === 1341)
            scene = "S8-N";
        if (n >= 1351 && n < 1394)
            continue;
        if (!raw.startsWith("  ") && line && !/^[▸◦]/.test(line)) {
            branch = {};
            if (!line.startsWith("?") && !line.startsWith("[") && !line.startsWith(">"))
                options = undefined;
        }
        if (line.startsWith(":::")) {
            if (line === ":::")
                conditions.pop();
            else
                conditions.push(conditionFix[n] ?? line.slice(4).replace(/ \(대표[^)]*\)/g, "").replace(/ 그리고 /g, "&").replace(/ 또는 /g, "|").replace("face가 다른 값", "face!=lensSmile"));
            continue;
        }
        const override = editorial[n];
        if (!override && (skipped.some(([a, b]) => range(a, b, n)) || range(129, 140, n) || range(304, 307, n) || n === 104))
            continue;
        const option = /^[▸◦] (.*)/.exec(line);
        if (option) {
            branch = assignments(line);
            if (options && Object.keys(branch).length)
                options.push({ line: n, text: plain(option[1]), flags: branch });
            continue;
        }
        let content = line;
        const rowConditions = [...conditions.filter(Boolean), ...Object.entries(branch).map(([k, v]) => k + "=" + v)];
        const albumAnswer = {229:"few",231:"many",233:"uncounted"}[n];
        if (albumAnswer) rowConditions.push("album="+albumAnswer);
        if (/^\[[^\]]+\] .+/.test(content) && /^\[(?:face|shooter|back)=/.test(content)) {
            const end = content.indexOf("]");
            rowConditions.push(content.slice(1, end).replace(/ 또는 /g, "|"));
            content = content.slice(end + 2);
        }
        const say = /^(나|문 사장|선생님|아이|지호 아빠|지은\(메시지\)): (.*)/.exec(content);
        let kind = override?.kind;
        let value = override?.text ?? "";
        if (!kind) {
            if (say) {
                kind = say[1].startsWith("지은") ? "message" : "dialogue";
                value = say[2];
            }
            else if (content.startsWith("· ")) {
                kind = "narration";
                value = content.slice(2);
            }
            else if (content.startsWith("(속) ")) {
                kind = "inner";
                value = content.slice(4);
            }
            else if (content.startsWith("? ")) {
                kind = "choice";
                value = content.slice(2);
            }
            else if (content.startsWith("⟡ ")) {
                kind = "action";
                value = plain(content.slice(2));
            }
            else if (content.startsWith("> ")) {
                kind = "document";
                value = plain(content.slice(2));
            }
            else if (/^\[컷/.test(content)) {
                kind = "cut";
            }
        }
        if (!kind)
            continue;
        if (kind === "choice")
            options = [];
        pages.push({ id: keys[n] ?? "script-" + n, line: n, scene, kind, text: value, speaker: say?.[1], when: rowConditions, ...(kind === "choice" ? { options } : {}) });
    }
    return pages;
}
const base = compile();
const copy = (from, to) => base.filter(p => range(from, to, p.line)).map(p => ({ ...p, id: "late-" + p.id, scene: "S5B", when: [...p.when, "book=unsure"] }));
export const pages = base.flatMap(p => {
    if (p.line === 959)
        return [p, ...copy(844, 877)];
    return [p];
});

writeFileSync(new URL("../src/013sf/manuscript.json", import.meta.url), JSON.stringify(pages, null, 2) + "\n");
