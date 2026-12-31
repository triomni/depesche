"""Synthetic dictations with a known clean version.

Labels per whitespace word: 0 keep, 1 delete, 2 taken back, 3 its replacement when that comes later.
-100 marks words whose right label is a matter of taste; they do not count in training.
"""
import bz2, random, re

KEEP, DROP, OLD, NEW, SKIP = 0, 1, 2, 3, -100
R = random.Random(7)
pick = lambda options: R.choice(options)
chance = lambda p: R.random() < p

COLORS = dict(de="blau grün rot gelb schwarz weiß grau orange lila türkis dunkelblau hellgrau rosa braun".split(),
              en="blue green red yellow black white gray orange purple teal navy pink brown beige".split())
DAYS = dict(de="Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag".split(),
            en="Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split())
SIDES = dict(de="links rechts oben unten".split(), en="left right".split())
UNITS = dict(de="Pixel Prozent Sekunden Minuten Millisekunden Stunden Tage Megabyte Einträge Zeilen Nutzer Versuche".split(),
             en="pixels percent seconds minutes milliseconds hours days megabytes entries lines users attempts".split())
NUMS = dict(de="zwei drei vier fünf sechs acht zehn zwölf 2 3 4 5 8 10 12 16 20 24 25 30 32 40 48 50 60 64 100 200 250 300 500 1000".split(),
            en="two three four five six eight ten twelve 2 3 4 5 8 10 12 16 20 24 25 30 32 40 48 50 60 64 100 200 250 300 500 1000".split())
TECH = "React Vue Svelte Angular Postgres SQLite MySQL Redis MongoDB Python Rust Go TypeScript JavaScript Java Kotlin Swift Docker Kubernetes Nginx Tailwind Bootstrap Vite Webpack Jest Vitest Playwright Cypress GraphQL REST".split()
FILES = "src/index.ts app.tsx login.tsx package.json README.md config.yaml utils/date.ts server.py main.rs styles.css api/routes.ts schema.sql Dockerfile .env tests/user.test.ts lib/parser.ts Header.vue settings.json".split()
IDENTS = "getUser fetchUser formatDate loadInvoices parseConfig handleSubmit isActive userId renderList createOrder useAuth sendMail maxRetries cartTotal UserService OrderTable".split()
NOUNS = dict(
 de=[("der","den","dem",n) for n in "Button Header Footer Server Filter Export Import Login Warenkorb Kalender Endpunkt Test Fehler Link Titel Text Ordner Index Build Cache Dialog Tooltip Spinner Timer".split()] +
    [("die","die","der",n) for n in "Seitenleiste Startseite Tabelle Datenbank Suche Funktion Datei Liste Karte Überschrift Fehlermeldung Schrift Navigation Einstellungsseite Bestellübersicht Schnittstelle Animation Spalte Rechnung Preisseite Übersicht Anmeldung Klasse Bibliothek".split()] +
    [("das","das","dem",n) for n in "Menü Logo Formular Dashboard Bild Icon Feld Modal Passwortfeld Eingabefeld Popup Skript Diagramm Impressum Layout Profil Paket Suchfeld".split()],
 en="button header footer server filter export import cart calendar endpoint test error link title folder index build cache dialog tooltip spinner timer sidebar homepage table database function file list card heading menu logo form dashboard image icon field modal popup script chart layout profile package".split())
INF_DE = "ändern löschen entfernen prüfen testen umbenennen verschieben kopieren anpassen aktualisieren verkleinern vergrößern ausblenden reparieren überarbeiten dokumentieren aufräumen ersetzen deaktivieren aktivieren optimieren umbauen neu schreiben,sortieren,erweitern,vereinfachen,ausprobieren,installieren,einbauen,anschauen".replace(" neu schreiben","").replace(" ",",").split(",")
IMP_DE = "Ändere Lösche Entferne Prüfe Teste Verschiebe Kopiere Aktualisiere Repariere Ersetze Deaktiviere Optimiere Sortiere Erweitere Vereinfache Installiere Verkleinere Vergrößere Dokumentiere Schreib Bau Mach Zeig Nimm Öffne Starte".split()
IMP_EN = "change delete remove check test rename move copy update fix hide refactor document replace disable enable optimize sort extend simplify install open add create build write show review rewrite clean start restart shrink resize".split()

def slot(kind, lang):
    if kind == "color": return pick(COLORS[lang])
    if kind == "day": return pick(DAYS[lang])
    if kind == "side": return pick(SIDES[lang])
    if kind == "num": return pick(NUMS[lang])
    if kind == "amount": return pick(NUMS[lang]) + " " + pick(UNITS[lang])
    if kind == "tech": return pick(TECH)
    if kind == "file": return pick(FILES)
    if kind == "ident": return pick(IDENTS)
    if kind == "np":
        if lang == "en": return pick(["the ", "the ", "the ", "a "]) + pick(NOUNS["en"])
        n = pick(NOUNS["de"]); return n[1] + " " + n[3]
    if kind == "npn":
        if lang == "en": return "the " + pick(NOUNS["en"])
        n = pick(NOUNS["de"]); return n[0] + " " + n[3]
    if kind == "npd":
        n = pick(NOUNS["de"]); return n[2] + " " + n[3]
    if kind == "inf": return pick(INF_DE)
    if kind == "imp": return pick(IMP_DE if lang == "de" else IMP_EN)

T = dict(
 de_inf=["{np} {inf}", "{np} in {file} {inf}", "in {file} {np} {inf}", "{np} {color} machen", "{np} auf {amount} setzen", "{np} und {np} {inf}",
   "{np} {inf}, aber {np} nicht anfassen", "{ident} in {ident2} umbenennen", "{np} nach {side} verschieben", "für {np} einen Test schreiben", "{np} nur {inf}, wenn {npn} leer ist",
   "schauen, warum {npn} abstürzt", "prüfen, ob {npn} mit {tech} funktioniert", "von {tech} auf {tech2} umsteigen", "{np} erst am {day} {inf}", "erklären, was {ident} macht",
   "nachsehen, wie lange {npn} braucht", "{np} von {num} auf {num2} erhöhen", "herausfinden, warum {ident} zweimal aufgerufen wird", "noch Tests für {ident} schreiben"],
 de_main=["{imp} {np} in {file}", "{imp} {np}, aber lass {np} so", "Der Hintergrund soll {color} sein", "{Npn} soll {color} werden", "{Npn} soll {color} sein", "{Npn} soll {amount} breit sein", "Das Ganze darf maximal {amount} dauern",
   "Wir brauchen {np} in {npd}", "Wenn {npn} leer ist, dann zeig {np} an", "Nimm {tech} für {np}", "Wir nehmen {tech}, nicht {tech2}", "Es soll {color} sein, nicht {color2}", "Ich glaube, {npn} hängt, wenn mehr als {amount} da sind",
   "{Npn} lädt zu langsam, vielleicht fehlt {npn}", "Lösch auf keinen Fall {np}", "Ich möchte, dass du {np} änderst", "Bis {day} muss {npn} fertig sein", "{Npn} soll nach {side}", "Benenne {ident} in {ident2} um",
   "Warum lädt {npn} so lange?", "Was ist der Unterschied zwischen {ident} und {ident2}?", "Sollen wir {tech} oder {tech2} nehmen?", "Fass {np} nicht an", "Ich brauche {np} bis {day}", "Mach {np} {color}", "Stell den Timeout auf {amount}",
   "Dann soll eine Meldung kommen", "Das klappt nur, wenn {npn} läuft", "Es gibt {amount}", "Die Schrift soll {amount} groß sein", "In {file} gibt es {ident}", "{Npn} ist zu klein", "Leg {np} in {file} an"],
 en_imp=["{imp} {np}", "{imp} {np} in {file}", "make {np} {color}", "set {np} to {amount}", "{imp} {np}, but don't touch {np}", "rename {ident} to {ident2}", "move {np} to the {side}", "write a test for {ident}",
   "{imp} {np} only if {npn} is empty", "check why {npn} crashes", "take a look at {file}", "check whether {npn} works with {tech}", "switch from {tech} to {tech2}", "explain what {ident} does", "increase {np} from {num} to {num2}",
   "find out why {ident} is called twice", "add tests for {ident}", "add a unit test for {np}", "remove the logs from {file}, but keep the errors", "cancel it after {amount}"],
 en_main=["The background should be {color}", "{Npn} should be {color}", "{Npn} should be {amount} wide", "The whole thing must not take longer than {amount}", "We need {np} in {npn}", "If {npn} is empty, show {np}",
   "Use {tech} for {np}", "We use {tech}, not {tech2}", "Make it {color}, not {color2}", "I think {npn} hangs when there are more than {amount}", "{Npn} loads too slowly, maybe {npn} is missing", "Never delete {np}",
   "{Npn} must be done by {day}", "Why does {npn} take so long?", "What is the difference between {ident} and {ident2}?", "Should we use {tech} or {tech2}?", "Don't touch {np}", "I need {np} by {day}", "Retry {num} times",
   "Then it should show an error message", "It only works if {npn} is running", "There are {amount}", "It should behave like a normal {tech} app", "Make it look like {npn}", "The retry should happen {num} times", "In {file} there is {ident}", "{Npn} is too small"])

SLOT = re.compile(r"\{(\w+?)(2?)\}")
def fill(template, lang):
    """Words with, for each, the slot it came from: (kind, slot number) or None."""
    out, at, n = [], 0, 0
    def add(text, tag):
        glued = out and text and not text[0].isspace() and out[-1][2]
        for i, w in enumerate(text.split()):
            if i == 0 and glued: out[-1][0] += w; out[-1][1] = out[-1][1] or tag
            else: out.append([w, tag, False])
        if out: out[-1][2] = bool(text) and not text[-1].isspace()
    for m in SLOT.finditer(template):
        add(template[at:m.start()], None)
        kind = m[1]; value = slot(kind.lower(), lang)
        if kind[0].isupper(): value = value[0].upper() + value[1:]
        add(value, (kind.lower(), n)); n += 1; at = m.end()
    add(template[at:], None)
    return [[w, t] for w, t, _ in out]

CUES = dict(
 de=["nein,","nein, warte,","warte, nein,","nee,","nee, warte,","quatsch,","äh, nein,","sorry,","ich meine","ich mein","ach nee,","Moment, nein,","nein, Quatsch,","besser gesagt","oder nein,","halt, nein,","stopp, nein,","Entschuldigung,","ne, doch lieber","nein, doch lieber","ach quatsch,","Korrektur,"],
 en=["no,","no, wait,","wait, no,","no wait,","sorry,","I mean","I mean,","scratch that,","oh wait,","actually no,","uh, no,","or rather","make that","nope,","correction,","no, sorry,","wait, actually"])
FILL = dict(
 de=["äh,","ähm,","äh","ähm","halt","mal","also,","also","ja","sozusagen","sag ich mal","weißt du,","öh,","hm,","irgendwie so,","na ja,"],
 en=["um,","uh,","um","uh","like,","like","you know,","you know","basically","basically,","I mean,","er,","hmm,","sort of like,","well,"])
OPEN = dict(
 de=["also,","also","okay,","ok, also,","okay, also pass auf,","ja, also,","ähm,","äh, also,","so,","gut,","hm,","na ja,","achso,","achso und","ach ja, und","pass auf,","hör mal,","okay, gut, also","und äh,","im,","im"],
 en=["so,","so","okay,","okay so","um,","uh,","well,","alright,","um, so","yeah, so","oh and","look,","right,","okay, um,","so basically,","so yeah,","hey,"])
FRAME = dict(
 de=["kannst du bitte","könntest du bitte","kannst du mal","könntest du mal","kannst du bitte mal","könntest du bitte mal","könntest du","würdest du bitte","kannst du mir bitte","magst du bitte","magst du mal","könntest du vielleicht mal","kannst du vielleicht bitte"],
 en=["could you please","can you please","could you","would you please","please","I would like you to","I'd like you to","I want you to","I need you to","I was wondering if you could","could you maybe","it would be great if you could","it would be nice if you could","can you go ahead and","go ahead and","what I want you to do is","I'd love for you to","can you"])
TAGS = dict(de=["okay?","ja?","ne?","oder so was.","weißt du?"], en=["okay?","you know?","right?","alright?"])

def lower_first(w): return w[0].lower() + w[1:] if len(w) > 1 and w[1:].islower() and not w.startswith("I") else w
def noun_de(w): return any(w.strip(",.?!") == n[3] for n in NOUNS["de"])

def labelled(text, label): return [[w, label] for w in text.split()]

def correct(words, lang):
    """The speaker says a wrong value first and takes it back."""
    slots = [i for i, (_, t) in enumerate(words) if t and t[0] in ("color","day","side","num","amount","tech","file","ident","np","npn")]
    out = [[w, KEEP] for w, _ in words]
    if not slots: return out
    tag = words[pick(slots)][1]
    span = [i for i, (_, t) in enumerate(words) if t == tag]
    a, b = span[0], span[-1] + 1
    value = " ".join(w for w, _ in words[a:b]); end = re.search(r"[,.?!]*$", value)[0]; value = value[:len(value)-len(end)] if end else value
    kind = tag[0]
    for _ in range(20):
        wrong = slot(kind, lang)
        if kind == "amount" and chance(.7): wrong = pick(NUMS[lang]) + " " + value.split()[1]
        if wrong.lower() != value.lower(): break
    if kind == "amount" and wrong.split()[1] == value.split()[1] and chance(.4): wrong = wrong.split()[0]
    if a == 0: wrong = wrong[0].upper() + wrong[1:]
    cue = pick(CUES[lang])
    if a > 0 and b < len(words) and b - a <= 2 and len(words) - b <= 3 and chance(.6) or (b < len(words) and a > 0 and chance(.25)):
        # Taken back only after the sentence: "soll blau sein. Nein, warte, grün."
        tail = [[w, KEEP] for w, _ in words[b:]]
        tail[-1][0] = re.sub(r"[.?!,]*$", pick([".", ".", ","]), tail[-1][0])
        stop = tail[-1][0].endswith(".")
        cue = cue[0].upper() + cue[1:] if stop else cue
        old = labelled(wrong, OLD); old[-1][0] += end
        return out[:a] + old + tail + labelled(cue, DROP) + labelled(value + pick([".", ".", ""]), NEW)
    old = labelled(wrong + pick([",", ",", ",", ".", ""]), OLD)
    if old[-1][0].endswith("."): cue = cue[0].upper() + cue[1:]
    new = out[a:b]
    if a == 0: new[0][0] = lower_first(new[0][0]) if not (lang == "de" and noun_de(new[0][0])) else new[0][0]
    return out[:a] + old + labelled(cue, DROP) + new + out[b:]

def stutter(words):
    if len(words) < 4: return words
    n = pick([1, 1, 1, 2, 2, 3]); a = R.randrange(0, len(words) - n)
    part = words[a:a+n]
    if any(l != KEEP or w[-1] in ",.?!" or w[0].isdigit() for w, l in part): return words
    copy = [[w, DROP] for w, _ in part]
    if chance(.4): copy[-1][0] += pick([",", "..."])
    again = [list(x) for x in part]
    if a == 0: again[0][0] = lower_first(again[0][0])
    return words[:a] + copy + again + words[a+n:]

def fillers(words, lang, p):
    out = []
    for i, w in enumerate(words):
        if i and chance(p) and not (words[i-1][1] in (OLD, DROP)): out += labelled(pick(FILL[lang]), DROP)
        out.append(w)
    return out

def noise(words):
    r = R.random()
    if r < .12: words = [[re.sub(r"[,.?!]+$", "", w) or w, l] for w, l in words]
    elif r < .2: words = [[w.lower(), l] for w, l in words]
    elif r < .35: words = [[w.rstrip(",") if chance(.5) else w, l] for w, l in words]
    return words

def sentence(lang):
    if lang == "de": framed, plain = T["de_inf"], T["de_main"]
    else: framed, plain = T["en_imp"], T["en_main"]
    request = chance(.45)
    words = fill(pick(framed if request else plain), lang)
    if not words[-1][0].endswith("?"): words[-1][0] += "."
    out = correct(words, lang) if chance(.3) else [[w, KEEP] for w, _ in words]
    if chance(.12): out = stutter(out)
    if chance(.45): out = fillers(out, lang, pick([.05, .12, .2]))
    if request:
        if lang == "de" or chance(.75):
            out = labelled(pick(FRAME[lang]), DROP) + out
            if chance(.5): out[-1][0] = re.sub(r"\.$", "?", out[-1][0])
        if lang == "de" and chance(.3):
            i = R.randrange(1, len(out)); 
            if out[i][1] == KEEP and out[i-1][1] in (KEEP, DROP): out.insert(i, ["bitte", DROP])
    elif lang == "de" and out[0][0] in IMP_DE + ["Fass","Leg","Stell","Benenne","Nimm"] and chance(.5): out[1:1] = labelled(pick(["bitte","mal","mal bitte","bitte mal","halt"]), DROP)
    if chance(.3):
        out[0][0] = lower_first(out[0][0]) if not (lang == "de" and noun_de(out[0][0])) else out[0][0]
        out = labelled(pick(OPEN[lang]), DROP) + out
    if chance(.05) and out[-1][1] == KEEP:
        out[-1][0] = re.sub(r"[.?!]*$", ",", out[-1][0]); out += labelled(pick(TAGS[lang]), DROP)
    for w in out: w[0] = re.sub(r"([,.?])[,.]+$", r"\1", w[0])
    out[0][0] = out[0][0][0].upper() + out[0][0][1:]
    return out

# Words that look like fillers or corrections and are not. Everything here stays.
MEANT = dict(de="""Halt den Server an, bevor du {np} änderst.|Halt die Verbindung offen, bis {npn} fertig ist.|Halt dich an die Regeln in {file}.|Führ den Test {num} mal aus.|Das passiert jedes mal bei {npd}.|Rechne die Breite mal {num}.|Versuch es {num} mal, dann brich ab.
Das nächste mal nimm {tech}.|Nimm {tech}, denn {tech2} reicht nicht.|Ändere {np} nicht, denn der Code ist eingefroren.|{Npn} fehlt, also stürzt {npn} ab.|Der Fehler kommt nur nachts, also liegt es an {npd}.|Halte {np} einfach.|Warte, bis {npn} fertig ist.|Warte {amount} und versuch es dann nochmal.
Nein, das ist falsch.|Nein, {npn} soll bleiben.|Wenn der Nutzer nein sagt, schließ {np}.|Zeig ja oder nein an.|Ja, mach das so.|Mach {np} {color}, nicht {color2}.|Nicht {tech}, sondern {tech2}.|Erst {tech}, dann {tech2}.|{Npn} soll {color} oder {color2} sein.|Kannst du auf {np} zugreifen?|Kannst du {tech}?|Kannst du {np} sehen?
Mach es so wie in {file}.|So wie es jetzt ist, ist {npn} zu groß.|Kein {tech}, nur {tech2}.|Die Meldung soll sorry heißen.|Bei einem Fehler zeig Entschuldigung an.|Stopp den Server und starte ihn neu.|{Npn} geht von {num} bis {num2}.|{Npn} ist {color} und {npn} ist {color2}.|Ich weiß nicht, ob {npn} geht.|Weißt du, warum {npn} abstürzt?|Mach es {amount} hoch und {amount} breit.|Im {day} ist nichts frei.|Im Header fehlt {npn}.|Im Ordner liegt {file}.
Lass {np} so, wie es ist.|Gut lesbar soll es sein.|{Npn} läuft gut.|Ändere {np} und {np}.|Sag mir, was du meinst.|Ich meine die Datei {file}.|Moment mal, {npn} fehlt.|Pass auf, dass {npn} nicht verloren geht.|Pass {np} an.|Ich sehe {np}, {np} und {np}.|Prüfe, ob das wirklich so ist.|{Npn} ist besser als {npn}.|Nein, nimm lieber {tech}.""",
 en="""Make it look like the old version.|It should behave like a normal link.|Sort them by name, like in {npn}.|Users like the old {tech} version.|I like {npn}.|Format it like {file}.|Wait {amount} before you retry.|Wait for {npn} to finish.|Wait until {npn} is ready.|No, that's wrong.|No, keep {np}.|If the user says no, close {np}.|Show yes or no.|Yes, do that.
Make {np} {color}, not {color2}.|Not {tech}, but {tech2}.|First {tech}, then {tech2}.|There is no {tech} here.|There are no tests for {ident}.|{Npn} should be {color} or {color2}.|Can you access {npn}?|Can you see {npn}?|Can you read {file}?|Do you know why {npn} crashes?|Show a message that says sorry.|The user should be able to {imp} {np}.|It is so slow that {npn} times out.|So that {npn} works, {imp} {np}.
I mean the file {file}.|What do you mean by {ident}?|You know {file} better than me.|Let me know when it is done.|{Npn} works well.|Is that right?|Move it right below {npn}.|It goes from {num} to {num2}.|{Npn} is {color} and {npn} is {color2}.|Make it {amount} high and {amount} wide.|Only check if {npn} is really gone.|Actually delete {np}, don't just hide it.|I just want you to review {file}.|Don't deploy this yet.|Leave it as it is.|I see {np}, {np} and {np}.|Rather use {tech}.|Correction of typos is fine.|Well done.|Look at {file}.|Look for {ident}.|The right side should be {color}.|Please is misspelled in {file}.""")
MEANT = {k: [t.strip() for t in v.replace("\n", "|").split("|")] for k, v in MEANT.items()}

def meant(lang):
    t = pick(MEANT[lang]); out = [[w, KEEP] for w, _ in fill(t, lang)]
    if t.startswith("Please is"): return out
    if chance(.2) and out[-1][0][-1] == ".": out = labelled(pick(["äh,","ähm,"] if lang == "de" else ["um,","uh,"]), DROP) + out
    return out

AMBIG = dict(de=set("halt mal also ja denn doch eben so gut okay ok bitte nein nee warte moment sorry quatsch entschuldigung".split()),
             en=set("like so well okay ok right please no wait sorry just actually really look yeah alright hey basically".split()))
FRAME_START = dict(de=("kannst du","könntest du","würdest du","könnten sie","können sie","weißt du"), en=("could you","can you","would you","will you","i would like you","i want you","i'd like you","i need you","you know","i mean"))

def natural(text, lang):
    """Everyday sentences teach that ordinary words stay, whatever the topic."""
    words = text.split(); out = [[w, KEEP] for w in words]
    bare = [re.sub(r"[^\w']", "", w.lower()) for w in words]
    for i, w in enumerate(bare):
        if w in ("bitte","please") and len(words) > 3: out[i][1] = DROP
        elif w not in AMBIG[lang]: continue
        elif lang == "de" and w == "denn": out[i][1] = KEEP if i and words[i-1].endswith(",") else (DROP if text.endswith("?") else SKIP)
        elif lang == "de" and w == "halt" and i == 0: pass
        elif lang == "de" and w == "mal" and i and (bare[i-1] in ("kannst","du","doch","schau","sieh","komm","hör","lass") ): out[i][1] = DROP
        elif lang == "de" and w == "mal" and i and re.match(r"(\d+|jedes|nächste|nächstes|letzte|erste|ein|zwei|drei|vier|fünf|paar|viele)$", bare[i-1]): pass
        elif lang == "en" and w == "like" and not (words[i].endswith(",")): pass
        elif lang == "en" and w in ("right","just","actually","really","look","no","well") and i: pass
        else: out[i][1] = SKIP
    low = text.lower()
    if low.startswith(FRAME_START[lang]):
        for i in range(min(4, len(out))): out[i][1] = SKIP
    if chance(.15): out = stutter(out)
    if chance(.4): out = fillers(out, lang, pick([.05, .1, .18]))
    if chance(.15): out = labelled(pick(OPEN[lang]), DROP) + out
    # A noun taken back: "den Hund, nein, die Katze".
    return out

def load(path, lang):
    rows = []
    with bz2.open(path, "rt") as f:
        for line in f:
            t = line.rstrip("\n").split("\t")[2]; n = len(t.split())
            if 4 <= n <= 22 and "Tom" not in t and "Mary" not in t and "Maria" not in t: rows.append(t)
    R.shuffle(rows); return rows[:160000]

NP = dict(de=re.compile(r"\b(den|die|das|dem|einen|eine) ([A-ZÄÖÜ][a-zäöüß]{3,})\b"), en=re.compile(r"\b(the|a|my|this) ([a-z]{3,})(?=[.,!?]| (?:is|was|are|in|on|at|to|for|and|of)\b)"))
def swap_np(text, lang, pool):
    m = NP[lang].search(text)
    if not m or m.start() == 0: return None
    other = pick(pool)
    if other[1] == m[2]: return None
    before, after = text[:m.start()].split(), text[m.end():]
    value = m[0] + (after.split(" ", 1)[0] if after and after[0] in ",.!?" else ""); rest = after.split(" ", 1)[1].split() if " " in after else []
    if after and after[0] not in " ,.!?": return None
    short = chance(.3) and other[0] == m[1]
    wrong = f"{other[0]} {other[1]}"
    return [[w, KEEP] for w in before] + ([[m[1], KEEP]] if short else []) + labelled((other[1] if short else wrong) + pick([",", ",", ""]), OLD) + labelled(pick(CUES[lang]), DROP) + [[w, KEEP] for w in (value.split()[1:] if short else value.split())] + [[w, KEEP] for w in rest]

class Source:
    def __init__(self, folder):
        self.rows = dict(de=load(f"{folder}/deu.tsv.bz2", "de"), en=load(f"{folder}/eng.tsv.bz2", "en"))
        self.pool = {l: [m.groups() for t in self.rows[l][:40000] if (m := NP[l].search(t))] for l in self.rows}
    def one(self, lang):
        r = R.random()
        if r < .42: return sentence(lang)
        if r < .55: return meant(lang)
        text = pick(self.rows[lang])
        if r < .68: return swap_np(text, lang, self.pool[lang]) or natural(text, lang)
        return natural(text, lang)
    def example(self):
        lang = pick(["de", "en"]); words = []
        for _ in range(pick([1, 1, 2, 2, 3, 4])): words += self.one(lang)
        return noise(words)[:90]
