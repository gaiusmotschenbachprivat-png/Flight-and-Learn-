// Italian ↔ German core vocabulary, ordered as a curriculum (most useful first).
// Pronunciation is a German-reader transcription; the stressed syllable is in capitals.
// Conventions: c/ci before e/i = "tsch", g/gi before e/i = "dsch", gn = "nj", gli = "lj",
// sc before e/i = "sch", ch = "k", z/zz = "ts", v = "w", è = open "ä", h is silent.

import type { LearnItem } from '../../domain/types'
import { adj, noun, verb, word } from './helpers'

export const WORDS: LearnItem[] = [
  // ── Begrüßung & Grundlagen ────────────────────────────────────────────────
  word('interj', 'ciao', 'hallo; tschüss', 'TSCHA-o', 'basics', 'A1', 'Ciao Marco, come stai?', 'Hallo Marco, wie geht es dir?', {
    grammarNote: 'Informell – zur Begrüßung und zum Abschied unter Freunden.',
  }),
  word('interj', 'buongiorno', 'guten Morgen; guten Tag', 'buon-DSCHOR-no', 'basics', 'A1', 'Buongiorno, come sta?', 'Guten Tag, wie geht es Ihnen?', {
    alternatives: ['guten Morgen', 'guten Tag'],
  }),
  word('interj', 'buonasera', 'guten Abend', 'buo-na-SE-ra', 'basics', 'A1', 'Buonasera a tutti!', 'Guten Abend allerseits!', {
    grammarNote: 'Wird ab dem frühen Nachmittag verwendet.',
  }),
  word('interj', 'grazie', 'danke', 'GRA-tsje', 'basics', 'A1', 'Grazie mille!', 'Vielen Dank!'),
  word('interj', 'prego', 'bitte (sehr); gern geschehen', 'PRÄ-go', 'basics', 'A1', '– Grazie! – Prego.', '– Danke! – Gern geschehen.', {
    alternatives: ['bitte', 'gern geschehen', 'bitte sehr'],
    grammarNote: 'Antwort auf „grazie“ – oder Aufforderung: „Prego, si accomodi“ (Bitte, nehmen Sie Platz).',
  }),
  word('expr', 'per favore', 'bitte (bei einer Bitte)', 'per fa-WO-re', 'basics', 'A1', 'Un caffè, per favore.', 'Einen Kaffee, bitte.', {
    alternatives: ['bitte'],
  }),
  word('interj', 'scusi', 'Entschuldigung (Sie)', 'SKU-si', 'basics', 'A1', 'Scusi, dov’è la stazione?', 'Entschuldigung, wo ist der Bahnhof?', {
    alternatives: ['Entschuldigung', 'entschuldigen Sie'],
    grammarNote: 'Höfliche Form; unter Freunden sagt man „scusa“.',
  }),
  word('adv', 'sì', 'ja', 'ssi', 'basics', 'A1', 'Sì, certo!', 'Ja, natürlich!', {
    grammarNote: 'Mit Akzent: „sì“ = ja; ohne Akzent ist „si“ ein Pronomen (sich, man).',
  }),
  word('adv', 'no', 'nein', 'no', 'basics', 'A1', 'No, grazie.', 'Nein, danke.'),
  word('interj', 'arrivederci', 'auf Wiedersehen', 'ar-ri-we-DER-tschi', 'basics', 'A1', 'Arrivederci e buona giornata!', 'Auf Wiedersehen und einen schönen Tag!'),
  word('adv', 'bene', 'gut (Adverb)', 'BÄ-ne', 'basics', 'A1', 'Sto bene, grazie.', 'Mir geht es gut, danke.', {
    alternatives: ['gut'],
    grammarNote: '„bene“ ist ein Adverb (wie?). Das Adjektiv lautet „buono“.',
  }),
  word('adv', 'male', 'schlecht', 'MA-le', 'basics', 'A1', 'Oggi mi sento male.', 'Heute fühle ich mich schlecht.'),
  word('adv', 'molto', 'sehr; viel', 'MOL-to', 'basics', 'A1', 'Il film è molto bello.', 'Der Film ist sehr schön.', {
    grammarNote: 'Vor Adjektiven unveränderlich (molto bello). Vor Nomen wird es angeglichen: molta pazienza, molti amici.',
  }),
  word('adv', 'poco', 'wenig', 'PO-ko', 'basics', 'A1', 'Ho poco tempo.', 'Ich habe wenig Zeit.', {
    grammarNote: '„un po’“ = ein bisschen: „Parlo un po’ d’italiano.“',
  }),
  word('adv', 'anche', 'auch', 'AN-ke', 'basics', 'A1', 'Vengo anch’io.', 'Ich komme auch.', {
    grammarNote: 'Vor „io“ wird es oft verkürzt: anch’io.',
  }),
  word('conj', 'e', 'und', 'e', 'basics', 'A1', 'Pane e burro.', 'Brot und Butter.', {
    grammarNote: 'Vor Vokalen oft „ed“: „io ed Elena“. Nicht verwechseln mit „è“ (er/sie/es ist).',
  }),
  word('conj', 'ma', 'aber', 'ma', 'basics', 'A1', 'Vorrei venire, ma non posso.', 'Ich würde gern kommen, aber ich kann nicht.'),
  word('conj', 'o', 'oder', 'o', 'basics', 'A1', 'Caffè o tè?', 'Kaffee oder Tee?'),
  word('prep', 'con', 'mit', 'kon', 'basics', 'A1', 'Vado al cinema con Marco.', 'Ich gehe mit Marco ins Kino.'),
  word('prep', 'senza', 'ohne', 'SÄN-tsa', 'basics', 'A1', 'Un caffè senza zucchero.', 'Einen Kaffee ohne Zucker.'),
  word('prep', 'per', 'für', 'per', 'basics', 'A1', 'Questo regalo è per te.', 'Dieses Geschenk ist für dich.'),

  // ── Fragewörter ───────────────────────────────────────────────────────────
  word('adv', 'dove', 'wo; wohin', 'DO-we', 'communication', 'A1', 'Dove abiti?', 'Wo wohnst du?', {
    alternatives: ['wo', 'wohin'],
    grammarNote: '„dove“ + „è“ wird zu „dov’è“.',
  }),
  word('adv', 'quando', 'wann', 'KWAN-do', 'communication', 'A1', 'Quando parte il treno?', 'Wann fährt der Zug ab?', {
    alternatives: ['wenn', 'als'],
    grammarNote: 'Als Konjunktion auch „wenn / als“: „Quando ero piccolo…“ (Als ich klein war…).',
  }),
  word('adv', 'perché', 'warum; weil', 'per-KE', 'communication', 'A1', 'Perché studi l’italiano?', 'Warum lernst du Italienisch?', {
    alternatives: ['warum', 'weil'],
    grammarNote: 'Frage und Antwort mit demselben Wort: „Perché? – Perché mi piace.“',
  }),
  word('adv', 'come', 'wie', 'KO-me', 'communication', 'A1', 'Come ti chiami?', 'Wie heißt du?'),
  word('pron', 'che cosa', 'was', 'ke KO-sa', 'communication', 'A1', 'Che cosa fai stasera?', 'Was machst du heute Abend?', {
    termAlternatives: ['cosa', 'che'],
    grammarNote: 'Umgangssprachlich auch nur „cosa“ oder „che“.',
  }),
  word('pron', 'chi', 'wer', 'ki', 'communication', 'A1', 'Chi è quella ragazza?', 'Wer ist das Mädchen dort?'),
  word('adv', 'quanto', 'wie viel', 'KWAN-to', 'shopping', 'A1', 'Quanto costa?', 'Wie viel kostet das?', {
    grammarNote: 'Wird angeglichen: quanta pasta, quanti anni, quante persone.',
  }),

  // ── Personen & Pronomen ──────────────────────────────────────────────────
  word('pron', 'io', 'ich', 'I-o', 'people', 'A1', 'Io sono Luca.', 'Ich bin Luca.', {
    grammarNote: 'Das Subjektpronomen wird meist weggelassen – die Verbform zeigt die Person: „Sono Luca.“',
  }),
  word('pron', 'tu', 'du', 'tu', 'people', 'A1', 'Tu sei di Milano?', 'Bist du aus Mailand?'),
  word('pron', 'lui', 'er', 'LU-i', 'people', 'A1', 'Lui è mio fratello.', 'Er ist mein Bruder.'),
  word('pron', 'lei', 'sie (Sg.); Sie (Höflichkeitsform)', 'LÄ-i', 'people', 'A1', 'Lei è di qui?', 'Sind Sie von hier? / Ist sie von hier?', {
    alternatives: ['sie', 'Sie'],
    grammarNote: 'Die Höflichkeitsform „Lei“ steht mit der 3. Person Singular: „Come sta?“ (Wie geht es Ihnen?).',
  }),
  word('pron', 'noi', 'wir', 'NO-i', 'people', 'A1', 'Noi andiamo al mare.', 'Wir fahren ans Meer.'),
  word('pron', 'voi', 'ihr', 'WO-i', 'people', 'A1', 'Voi siete italiani?', 'Seid ihr Italiener?'),
  word('pron', 'loro', 'sie (Pl.)', 'LO-ro', 'people', 'A1', 'Loro abitano a Torino.', 'Sie wohnen in Turin.', { alternatives: ['sie'] }),

  // ── Wichtigste Verben ─────────────────────────────────────────────────────
  verb('essere', 'sein', 'ÄS-se-re', 'sono, sei, è, siamo, siete, sono', 'basics', 'A1', 'Sono tedesca.', 'Ich bin Deutsche.', {
    irregular: true,
    grammarNote: 'Unregelmäßig. „è“ (er/sie/es ist) immer mit Akzent. Passato prossimo: sono stato/stata.',
  }),
  verb('avere', 'haben', 'a-WE-re', 'ho, hai, ha, abbiamo, avete, hanno', 'basics', 'A1', 'Ho due fratelli.', 'Ich habe zwei Brüder.', {
    irregular: true,
    grammarNote: 'Das „h“ ist stumm: ho [o], hanno [AN-no]. Das Alter wird mit „avere“ angegeben: Ho trent’anni.',
  }),
  verb('stare', 'sein; sich befinden; bleiben', 'STA-re', 'sto, stai, sta, stiamo, state, stanno', 'basics', 'A1', 'Come stai?', 'Wie geht es dir?', {
    irregular: true,
    alternatives: ['sich befinden', 'bleiben', 'sein'],
    grammarNote: 'Für das Befinden: „Sto bene“. Mit Gerundium für Verlaufsform: „Sto mangiando“ (Ich esse gerade).',
  }),
  verb('fare', 'machen; tun', 'FA-re', 'faccio, fai, fa, facciamo, fate, fanno', 'basics', 'A1', 'Che cosa fai domani?', 'Was machst du morgen?', {
    irregular: true,
    alternatives: ['machen', 'tun'],
    grammarNote: 'Viele feste Wendungen: fare colazione (frühstücken), fare la spesa (einkaufen), fa caldo (es ist warm).',
  }),
  verb('andare', 'gehen; fahren', 'an-DA-re', 'vado, vai, va, andiamo, andate, vanno', 'travel', 'A1', 'Vado al lavoro in bicicletta.', 'Ich fahre mit dem Fahrrad zur Arbeit.', {
    irregular: true,
    alternatives: ['gehen', 'fahren'],
    grammarNote: 'Passato prossimo mit „essere“: sono andato/andata. Städte mit „a“ (vado a Roma), Länder mit „in“ (vado in Italia).',
  }),
  verb('venire', 'kommen', 'we-NI-re', 'vengo, vieni, viene, veniamo, venite, vengono', 'basics', 'A1', 'Vieni con noi?', 'Kommst du mit uns?', {
    irregular: true,
    grammarNote: 'Passato prossimo mit „essere“: sono venuto/venuta.',
  }),
  verb('chiamarsi', 'heißen', 'kja-MAR-si', 'mi chiamo, ti chiami, si chiama, ci chiamiamo, vi chiamate, si chiamano', 'people', 'A1', 'Mi chiamo Anna.', 'Ich heiße Anna.', {
    grammarNote: 'Reflexives Verb: wörtlich „sich nennen“.',
  }),
  verb('parlare', 'sprechen', 'par-LA-re', 'parlo, parli, parla, parliamo, parlate, parlano', 'communication', 'A1', 'Parli italiano?', 'Sprichst du Italienisch?', {
    alternatives: ['reden'],
    grammarNote: 'Regelmäßiges Verb auf -are – Muster für alle anderen.',
  }),
  verb('capire', 'verstehen', 'ka-PI-re', 'capisco, capisci, capisce, capiamo, capite, capiscono', 'communication', 'A1', 'Scusi, non capisco.', 'Entschuldigung, ich verstehe nicht.', {
    grammarNote: 'Verb auf -ire mit Stammerweiterung -isc- (außer bei noi und voi).',
  }),
  verb('volere', 'wollen', 'wo-LE-re', 'voglio, vuoi, vuole, vogliamo, volete, vogliono', 'basics', 'A1', 'Voglio imparare l’italiano.', 'Ich will Italienisch lernen.', {
    irregular: true,
    grammarNote: 'Höflicher: „vorrei“ (ich möchte) – Konditional von volere.',
  }),
  verb('potere', 'können; dürfen', 'po-TE-re', 'posso, puoi, può, possiamo, potete, possono', 'basics', 'A1', 'Posso entrare?', 'Darf ich hereinkommen?', {
    irregular: true,
    alternatives: ['können', 'dürfen'],
    grammarNote: 'Für Möglichkeit und Erlaubnis. Gelerntes Können heißt „sapere“: So nuotare (Ich kann schwimmen).',
  }),
  verb('dovere', 'müssen', 'do-WE-re', 'devo, devi, deve, dobbiamo, dovete, devono', 'basics', 'A1', 'Devo partire presto.', 'Ich muss früh abreisen.', {
    irregular: true,
    alternatives: ['sollen'],
  }),
  verb('sapere', 'wissen; können (gelernt)', 'sa-PE-re', 'so, sai, sa, sappiamo, sapete, sanno', 'basics', 'A1', 'Non lo so.', 'Ich weiß es nicht.', {
    irregular: true,
    alternatives: ['wissen', 'können'],
  }),
  verb('mangiare', 'essen', 'man-DSCHA-re', 'mangio, mangi, mangia, mangiamo, mangiate, mangiano', 'food', 'A1', 'Mi piace mangiare la pizza.', 'Ich esse gerne Pizza.', {
    grammarNote: 'Das „i“ dient nur der Aussprache [dsch]: tu mangi (nicht „mangii“).',
  }),
  verb('bere', 'trinken', 'BE-re', 'bevo, bevi, beve, beviamo, bevete, bevono', 'food', 'A1', 'Bevo un bicchiere d’acqua.', 'Ich trinke ein Glas Wasser.', {
    irregular: true,
    grammarNote: 'Stamm „bev-“ (vom lateinischen bibere). Passato prossimo: ho bevuto.',
  }),
  verb('abitare', 'wohnen', 'a-bi-TA-re', 'abito, abiti, abita, abitiamo, abitate, abitano', 'home', 'A1', 'Abito a Monaco.', 'Ich wohne in München.', {
    grammarNote: 'Betonung auf der drittletzten Silbe: A-bi-to. Städte mit „a“, Länder mit „in“.',
  }),
  verb('lavorare', 'arbeiten', 'la-wo-RA-re', 'lavoro, lavori, lavora, lavoriamo, lavorate, lavorano', 'work', 'A1', 'Lavoro in un ufficio.', 'Ich arbeite in einem Büro.'),
  verb('studiare', 'lernen; studieren', 'stu-DJA-re', 'studio, studi, studia, studiamo, studiate, studiano', 'study', 'A1', 'Studio l’italiano da un anno.', 'Ich lerne seit einem Jahr Italienisch.', {
    alternatives: ['lernen', 'studieren'],
    grammarNote: '„da“ + Zeitraum = seit: da un anno (seit einem Jahr), mit Präsens.',
  }),
  verb('prendere', 'nehmen', 'PRÄN-de-re', 'prendo, prendi, prende, prendiamo, prendete, prendono', 'basics', 'A1', 'Prendo il treno delle otto.', 'Ich nehme den Zug um acht.', {
    grammarNote: 'Auch für Essen und Getränke bestellen: „Prendo un caffè“. Passato prossimo: ho preso.',
  }),
  verb('vedere', 'sehen', 'we-DE-re', 'vedo, vedi, vede, vediamo, vedete, vedono', 'basics', 'A1', 'Ci vediamo stasera!', 'Wir sehen uns heute Abend!', {
    grammarNote: 'Passato prossimo: ho visto.',
  }),
  verb('sentire', 'hören; fühlen', 'sen-TI-re', 'sento, senti, sente, sentiamo, sentite, sentono', 'communication', 'A1', 'Senti questa canzone!', 'Hör dir dieses Lied an!', {
    alternatives: ['hören', 'fühlen', 'spüren'],
    grammarNote: 'Reflexiv „sentirsi“ = sich fühlen: Mi sento bene.',
  }),
  verb('dormire', 'schlafen', 'dor-MI-re', 'dormo, dormi, dorme, dormiamo, dormite, dormono', 'home', 'A1', 'Dormo otto ore a notte.', 'Ich schlafe acht Stunden pro Nacht.'),
  verb('dire', 'sagen', 'DI-re', 'dico, dici, dice, diciamo, dite, dicono', 'communication', 'A1', 'Che cosa dici?', 'Was sagst du?', {
    irregular: true,
    grammarNote: 'Passato prossimo: ho detto.',
  }),
  verb('leggere', 'lesen', 'LÄD-dsche-re', 'leggo, leggi, legge, leggiamo, leggete, leggono', 'leisure', 'A1', 'Leggo il giornale ogni mattina.', 'Ich lese jeden Morgen die Zeitung.', {
    grammarNote: 'Aussprache wechselt: leggo [LÄG-go], leggi [LÄD-dschi]. Passato prossimo: ho letto.',
  }),
  verb('scrivere', 'schreiben', 'SKRI-we-re', 'scrivo, scrivi, scrive, scriviamo, scrivete, scrivono', 'communication', 'A1', 'Scrivo una mail a Giulia.', 'Ich schreibe Giulia eine E-Mail.', {
    grammarNote: 'Passato prossimo: ho scritto.',
  }),
  verb('comprare', 'kaufen', 'kom-PRA-re', 'compro, compri, compra, compriamo, comprate, comprano', 'shopping', 'A1', 'Compro il pane al supermercato.', 'Ich kaufe das Brot im Supermarkt.'),
  verb('pagare', 'bezahlen', 'pa-GA-re', 'pago, paghi, paga, paghiamo, pagate, pagano', 'shopping', 'A1', 'Posso pagare con la carta?', 'Kann ich mit Karte bezahlen?', {
    alternatives: ['zahlen'],
    grammarNote: 'Vor -i wird ein „h“ eingefügt, damit das g hart bleibt: tu paghi.',
  }),
  verb('cercare', 'suchen', 'tscher-KA-re', 'cerco, cerchi, cerca, cerchiamo, cercate, cercano', 'basics', 'A1', 'Cerco la stazione.', 'Ich suche den Bahnhof.', {
    grammarNote: 'Vor -i wird ein „h“ eingefügt: tu cerchi [TSCHER-ki].',
  }),
  verb('trovare', 'finden', 'tro-WA-re', 'trovo, trovi, trova, troviamo, trovate, trovano', 'basics', 'A1', 'Non trovo le chiavi.', 'Ich finde die Schlüssel nicht.'),
  verb('aspettare', 'warten (auf)', 'as-pet-TA-re', 'aspetto, aspetti, aspetta, aspettiamo, aspettate, aspettano', 'basics', 'A1', 'Ti aspetto davanti al bar.', 'Ich warte vor der Bar auf dich.', {
    alternatives: ['warten', 'erwarten'],
    grammarNote: 'Ohne Präposition: aspettare qualcuno = auf jemanden warten.',
  }),
  verb('arrivare', 'ankommen', 'ar-ri-WA-re', 'arrivo, arrivi, arriva, arriviamo, arrivate, arrivano', 'travel', 'A1', 'Il treno arriva alle nove.', 'Der Zug kommt um neun an.', {
    grammarNote: 'Passato prossimo mit „essere“: sono arrivato/arrivata.',
  }),
  verb('partire', 'abfahren; abreisen', 'par-TI-re', 'parto, parti, parte, partiamo, partite, partono', 'travel', 'A1', 'Partiamo domani mattina.', 'Wir reisen morgen früh ab.', {
    alternatives: ['abfahren', 'abreisen', 'losfahren'],
    grammarNote: 'Passato prossimo mit „essere“: sono partito/partita.',
  }),
  verb('tornare', 'zurückkommen; zurückkehren', 'tor-NA-re', 'torno, torni, torna, torniamo, tornate, tornano', 'travel', 'A1', 'Torno a casa alle sei.', 'Ich komme um sechs nach Hause.', {
    alternatives: ['zurückkommen', 'zurückkehren', 'zurückgehen'],
  }),
  verb('uscire', 'ausgehen; hinausgehen', 'u-SCHI-re', 'esco, esci, esce, usciamo, uscite, escono', 'leisure', 'A1', 'Stasera esco con gli amici.', 'Heute Abend gehe ich mit Freunden aus.', {
    irregular: true,
    alternatives: ['ausgehen', 'hinausgehen', 'rausgehen'],
    grammarNote: 'Stammwechsel u → e in den betonten Formen: esco, esci, esce, escono.',
  }),
  verb('piacere', 'gefallen', 'pja-TSCHE-re', 'piaccio, piaci, piace, piacciamo, piacete, piacciono', 'feelings', 'A1', 'Mi piace il mare.', 'Mir gefällt das Meer.', {
    irregular: true,
    alternatives: ['mögen'],
    grammarNote: 'Die Sache ist Subjekt: mi piace + Singular, mi piacciono + Plural (Mi piacciono i gatti).',
  }),
  verb('conoscere', 'kennen; kennenlernen', 'ko-NO-sche-re', 'conosco, conosci, conosce, conosciamo, conoscete, conoscono', 'people', 'A2', 'Conosci un buon ristorante?', 'Kennst du ein gutes Restaurant?', {
    alternatives: ['kennen', 'kennenlernen'],
    grammarNote: 'Aussprache wechselt: conosco [-SKO], conosci [-SCHI].',
  }),
  verb('aprire', 'öffnen', 'a-PRI-re', 'apro, apri, apre, apriamo, aprite, aprono', 'home', 'A1', 'Puoi aprire la finestra?', 'Kannst du das Fenster öffnen?', {
    alternatives: ['aufmachen'],
    grammarNote: 'Passato prossimo: ho aperto.',
  }),
  verb('chiudere', 'schließen', 'KJU-de-re', 'chiudo, chiudi, chiude, chiudiamo, chiudete, chiudono', 'shopping', 'A1', 'Il negozio chiude alle sette.', 'Das Geschäft schließt um sieben.', {
    alternatives: ['zumachen'],
    grammarNote: 'Passato prossimo: ho chiuso.',
  }),
  verb('ascoltare', 'zuhören; hören', 'as-kol-TA-re', 'ascolto, ascolti, ascolta, ascoltiamo, ascoltate, ascoltano', 'leisure', 'A1', 'Ascolto la radio in macchina.', 'Ich höre im Auto Radio.', {
    alternatives: ['zuhören', 'hören', 'anhören'],
  }),
  verb('guardare', 'anschauen; ansehen', 'guar-DA-re', 'guardo, guardi, guarda, guardiamo, guardate, guardano', 'leisure', 'A1', 'Guardiamo un film?', 'Schauen wir einen Film?', {
    alternatives: ['schauen', 'anschauen', 'ansehen', 'gucken'],
  }),
  verb('cucinare', 'kochen', 'ku-tschi-NA-re', 'cucino, cucini, cucina, cuciniamo, cucinate, cucinano', 'food', 'A1', 'Stasera cucino io.', 'Heute Abend koche ich.'),
  verb('giocare', 'spielen', 'dscho-KA-re', 'gioco, giochi, gioca, giochiamo, giocate, giocano', 'leisure', 'A1', 'I bambini giocano in giardino.', 'Die Kinder spielen im Garten.', {
    grammarNote: 'Sportarten mit „a“: giocare a calcio, a tennis. Ein Instrument spielen heißt „suonare“.',
  }),
  verb('imparare', 'lernen', 'im-pa-RA-re', 'imparo, impari, impara, impariamo, imparate, imparano', 'study', 'A1', 'Impariamo dieci parole al giorno.', 'Wir lernen zehn Wörter pro Tag.', {
    grammarNote: '„imparare“ = etwas Neues lernen; „studiare“ = gezielt lernen, studieren.',
  }),
  verb('dare', 'geben', 'DA-re', 'do, dai, dà, diamo, date, danno', 'basics', 'A2', 'Mi dai il sale, per favore?', 'Gibst du mir bitte das Salz?', {
    irregular: true,
    grammarNote: '„dà“ (er/sie gibt) mit Akzent – zur Unterscheidung von der Präposition „da“.',
  }),
  verb('mettere', 'legen; stellen; setzen', 'MET-te-re', 'metto, metti, mette, mettiamo, mettete, mettono', 'home', 'A2', 'Metto il latte nel frigorifero.', 'Ich stelle die Milch in den Kühlschrank.', {
    alternatives: ['legen', 'stellen', 'setzen', 'tun'],
    grammarNote: 'Passato prossimo: ho messo. „mettersi“ = sich anziehen.',
  }),
  verb('pensare', 'denken; glauben', 'pen-SA-re', 'penso, pensi, pensa, pensiamo, pensate, pensano', 'communication', 'A1', 'Penso di sì.', 'Ich glaube schon.', {
    alternatives: ['denken', 'glauben', 'meinen'],
    grammarNote: 'pensare a qualcuno = an jemanden denken.',
  }),
  verb('aiutare', 'helfen', 'a-ju-TA-re', 'aiuto, aiuti, aiuta, aiutiamo, aiutate, aiutano', 'communication', 'A1', 'Posso aiutarti?', 'Kann ich dir helfen?', {
    grammarNote: 'Mit direktem Objekt (Akkusativ): aiutare qualcuno.',
  }),
  verb('costare', 'kosten', 'kos-TA-re', 'costo, costi, costa, costiamo, costate, costano', 'shopping', 'A1', 'Quanto costa il biglietto?', 'Wie viel kostet die Fahrkarte?', {
    grammarNote: 'Meist in der 3. Person: costa (Sg.), costano (Pl.).',
  }),
  verb('chiedere', 'fragen; bitten um', 'KJÄ-de-re', 'chiedo, chiedi, chiede, chiediamo, chiedete, chiedono', 'communication', 'A2', 'Chiedo informazioni alla reception.', 'Ich frage an der Rezeption nach Informationen.', {
    alternatives: ['fragen', 'bitten'],
    grammarNote: 'chiedere qualcosa a qualcuno. Passato prossimo: ho chiesto.',
  }),
  verb('rispondere', 'antworten', 'ris-PON-de-re', 'rispondo, rispondi, risponde, rispondiamo, rispondete, rispondono', 'communication', 'A2', 'Non risponde al telefono.', 'Er geht nicht ans Telefon.', {
    alternatives: ['beantworten'],
    grammarNote: 'rispondere a qualcuno/qualcosa. Passato prossimo: ho risposto.',
  }),
  verb('vivere', 'leben', 'WI-we-re', 'vivo, vivi, vive, viviamo, vivete, vivono', 'home', 'A1', 'Vivo in Italia da tre anni.', 'Ich lebe seit drei Jahren in Italien.', {
    grammarNote: 'Passato prossimo: ho vissuto / sono vissuto.',
  }),
  verb('viaggiare', 'reisen', 'wjad-DSCHA-re', 'viaggio, viaggi, viaggia, viaggiamo, viaggiate, viaggiano', 'travel', 'A1', 'Mi piace viaggiare in treno.', 'Ich reise gern mit dem Zug.'),
  verb('finire', 'beenden; aufhören', 'fi-NI-re', 'finisco, finisci, finisce, finiamo, finite, finiscono', 'work', 'A2', 'Finisco di lavorare alle cinque.', 'Ich höre um fünf auf zu arbeiten.', {
    alternatives: ['beenden', 'aufhören', 'fertig machen', 'enden'],
    grammarNote: 'Verb mit -isc- wie capire.',
  }),
  verb('amare', 'lieben', 'a-MA-re', 'amo, ami, ama, amiamo, amate, amano', 'feelings', 'A1', 'Amo la musica italiana.', 'Ich liebe italienische Musik.'),
  verb('credere', 'glauben', 'KRE-de-re', 'credo, credi, crede, crediamo, credete, credono', 'communication', 'A2', 'Non ci credo!', 'Das glaube ich nicht!'),

  // ── Familie & Menschen ───────────────────────────────────────────────────
  noun('famiglia', 'la', 'die Familie', 'le famiglie', 'f', 'fa-MIL-ja', 'people', 'A1', 'La mia famiglia vive a Roma.', 'Meine Familie lebt in Rom.'),
  noun('madre', 'la', 'die Mutter', 'le madri', 'f', 'MA-dre', 'people', 'A1', 'Mia madre è insegnante.', 'Meine Mutter ist Lehrerin.', {
    grammarNote: 'Possessiv + Familienmitglied im Singular ohne Artikel: mia madre (aber: le mie sorelle).',
  }),
  noun('padre', 'il', 'der Vater', 'i padri', 'm', 'PA-dre', 'people', 'A1', 'Mio padre lavora in banca.', 'Mein Vater arbeitet bei einer Bank.'),
  noun('fratello', 'il', 'der Bruder', 'i fratelli', 'm', 'fra-TÄL-lo', 'people', 'A1', 'Ho un fratello e una sorella.', 'Ich habe einen Bruder und eine Schwester.', {
    grammarNote: '„i fratelli“ kann auch „die Geschwister“ bedeuten.',
  }),
  noun('sorella', 'la', 'die Schwester', 'le sorelle', 'f', 'so-RÄL-la', 'people', 'A1', 'Mia sorella abita a Napoli.', 'Meine Schwester wohnt in Neapel.'),
  noun('figlio', 'il', 'der Sohn', 'i figli', 'm', 'FIL-jo', 'people', 'A1', 'Il loro figlio ha dieci anni.', 'Ihr Sohn ist zehn Jahre alt.', {
    grammarNote: '„i figli“ = die Söhne oder die Kinder (eines Elternpaares).',
  }),
  noun('figlia', 'la', 'die Tochter', 'le figlie', 'f', 'FIL-ja', 'people', 'A1', 'Mia figlia studia medicina.', 'Meine Tochter studiert Medizin.'),
  noun('uomo', "l'", 'der Mann', 'gli uomini', 'm', 'UO-mo', 'people', 'A1', 'L’uomo con il cappello è mio zio.', 'Der Mann mit dem Hut ist mein Onkel.', {
    irregular: true,
    grammarNote: 'Unregelmäßiger Plural: gli uomini.',
  }),
  noun('donna', 'la', 'die Frau', 'le donne', 'f', 'DON-na', 'people', 'A1', 'La donna legge un libro.', 'Die Frau liest ein Buch.'),
  noun('bambino', 'il', 'das Kind (Junge)', 'i bambini', 'm', 'bam-BI-no', 'people', 'A1', 'Il bambino dorme.', 'Das Kind schläft.', {
    alternatives: ['das Kind', 'der Junge'],
    grammarNote: 'Weiblich: la bambina (das Mädchen).',
  }),
  noun('amico', "l'", 'der Freund', 'gli amici', 'm', 'a-MI-ko', 'people', 'A1', 'Esco con gli amici.', 'Ich gehe mit Freunden aus.', {
    grammarNote: 'Plural „amici“ mit weichem c [a-MI-tschi]. Weiblich: l’amica, le amiche.',
  }),
  noun('ragazzo', 'il', 'der Junge; der junge Mann', 'i ragazzi', 'm', 'ra-GAT-tso', 'people', 'A1', 'Il ragazzo gioca a calcio.', 'Der Junge spielt Fußball.', {
    alternatives: ['der Junge', 'der junge Mann', 'der Freund'],
    grammarNote: '„il mio ragazzo“ = mein (fester) Freund.',
  }),
  noun('ragazza', 'la', 'das Mädchen; die junge Frau', 'le ragazze', 'f', 'ra-GAT-tsa', 'people', 'A1', 'La ragazza parla tre lingue.', 'Das Mädchen spricht drei Sprachen.', {
    alternatives: ['das Mädchen', 'die junge Frau', 'die Freundin'],
    grammarNote: '„la mia ragazza“ = meine (feste) Freundin.',
  }),
  noun('nome', 'il', 'der Name', 'i nomi', 'm', 'NO-me', 'people', 'A1', 'Qual è il tuo nome?', 'Wie ist dein Name?', {
    alternatives: ['der Vorname'],
  }),
  noun('signora', 'la', 'die Frau (Anrede); die Dame', 'le signore', 'f', 'sin-JO-ra', 'people', 'A1', 'Buongiorno, signora Bianchi!', 'Guten Tag, Frau Bianchi!', {
    alternatives: ['die Dame', 'die Frau'],
  }),
  noun('signore', 'il', 'der Herr', 'i signori', 'm', 'sin-JO-re', 'people', 'A1', 'Il signore al tavolo due vuole il conto.', 'Der Herr an Tisch zwei möchte die Rechnung.', {
    grammarNote: 'Vor Namen verkürzt: il signor Rossi.',
  }),

  // ── Essen & Trinken ──────────────────────────────────────────────────────
  noun('caffè', 'il', 'der Kaffee', 'i caffè', 'm', 'kaf-FÄ', 'food', 'A1', 'Prendiamo un caffè?', 'Trinken wir einen Kaffee?', {
    grammarNote: 'Unveränderlich im Plural. In Italien ist „un caffè“ ein Espresso.',
  }),
  noun('acqua', "l'", 'das Wasser', 'le acque', 'f', 'AK-kwa', 'food', 'A1', 'Una bottiglia d’acqua naturale, per favore.', 'Eine Flasche stilles Wasser, bitte.', {
    grammarNote: 'acqua naturale = stilles Wasser, acqua frizzante = Sprudelwasser.',
  }),
  noun('pane', 'il', 'das Brot', 'i pani', 'm', 'PA-ne', 'food', 'A1', 'Il pane è ancora caldo.', 'Das Brot ist noch warm.'),
  noun('vino', 'il', 'der Wein', 'i vini', 'm', 'WI-no', 'food', 'A1', 'Un bicchiere di vino rosso, per favore.', 'Ein Glas Rotwein, bitte.'),
  noun('birra', 'la', 'das Bier', 'le birre', 'f', 'BIR-ra', 'food', 'A1', 'Una birra piccola, per favore.', 'Ein kleines Bier, bitte.'),
  noun('latte', 'il', 'die Milch', null, 'm', 'LAT-te', 'food', 'A1', 'Il latte è nel frigorifero.', 'Die Milch ist im Kühlschrank.', {
    grammarNote: 'Achtung Genus: „il latte“ ist im Italienischen maskulin.',
  }),
  noun('formaggio', 'il', 'der Käse', 'i formaggi', 'm', 'for-MAD-dscho', 'food', 'A1', 'Il parmigiano è un formaggio stagionato.', 'Parmesan ist ein gereifter Käse.'),
  noun('carne', 'la', 'das Fleisch', 'le carni', 'f', 'KAR-ne', 'food', 'A1', 'Non mangio carne.', 'Ich esse kein Fleisch.', {
    grammarNote: 'Verneinung ohne Artikel: „non mangio carne“ (kein Fleisch).',
  }),
  noun('pesce', 'il', 'der Fisch', 'i pesci', 'm', 'PE-sche', 'food', 'A1', 'Il pesce è freschissimo.', 'Der Fisch ist ganz frisch.'),
  noun('frutta', 'la', 'das Obst', null, 'f', 'FRUT-ta', 'food', 'A1', 'Mangio frutta ogni giorno.', 'Ich esse jeden Tag Obst.', {
    grammarNote: 'Sammelbegriff, wird im Singular verwendet. Ein einzelnes Stück: un frutto.',
  }),
  noun('verdura', 'la', 'das Gemüse', 'le verdure', 'f', 'wer-DU-ra', 'food', 'A1', 'Compro la verdura al mercato.', 'Ich kaufe das Gemüse auf dem Markt.'),
  noun('mela', 'la', 'der Apfel', 'le mele', 'f', 'ME-la', 'food', 'A1', 'Vorrei un chilo di mele.', 'Ich hätte gern ein Kilo Äpfel.'),
  noun('pomodoro', 'il', 'die Tomate', 'i pomodori', 'm', 'po-mo-DO-ro', 'food', 'A1', 'Ho comprato un chilo di pomodori.', 'Ich habe ein Kilo Tomaten gekauft.', {
    grammarNote: 'Maskulin im Italienischen (il pomodoro), feminin im Deutschen.',
  }),
  noun('zucchero', 'lo', 'der Zucker', null, 'm', 'TSUK-ke-ro', 'food', 'A1', 'Prendo il caffè senza zucchero.', 'Ich trinke den Kaffee ohne Zucker.', {
    grammarNote: '„lo“ vor z, s + Konsonant, gn, ps, x und y.',
  }),
  noun('sale', 'il', 'das Salz', null, 'm', 'SA-le', 'food', 'A1', 'Manca un po’ di sale.', 'Es fehlt ein bisschen Salz.'),
  noun('colazione', 'la', 'das Frühstück', 'le colazioni', 'f', 'ko-la-TSJO-ne', 'food', 'A1', 'Faccio colazione alle sette.', 'Ich frühstücke um sieben.', {
    grammarNote: 'fare colazione = frühstücken.',
  }),
  noun('pranzo', 'il', 'das Mittagessen', 'i pranzi', 'm', 'PRAN-tso', 'food', 'A1', 'Il pranzo è pronto!', 'Das Mittagessen ist fertig!'),
  noun('cena', 'la', 'das Abendessen', 'le cene', 'f', 'TSCHE-na', 'food', 'A1', 'Ti invito a cena.', 'Ich lade dich zum Abendessen ein.'),
  noun('ristorante', 'il', 'das Restaurant', 'i ristoranti', 'm', 'ris-to-RAN-te', 'food', 'A1', 'Conosco un ristorante tipico.', 'Ich kenne ein typisches Restaurant.'),
  noun('conto', 'il', 'die Rechnung', 'i conti', 'm', 'KON-to', 'food', 'A1', 'Il conto, per favore.', 'Die Rechnung, bitte.', {
    alternatives: ['das Konto'],
    grammarNote: 'Auch „das Konto“ (conto in banca).',
  }),
  noun('bicchiere', 'il', 'das Glas (Trinkglas)', 'i bicchieri', 'm', 'bik-KJÄ-re', 'food', 'A1', 'Un bicchiere di vino bianco.', 'Ein Glas Weißwein.', {
    alternatives: ['das Glas'],
    grammarNote: 'Das Material Glas heißt „il vetro“.',
  }),
  noun('piatto', 'il', 'der Teller; das Gericht', 'i piatti', 'm', 'PJAT-to', 'food', 'A1', 'Qual è il piatto del giorno?', 'Was ist das Tagesgericht?', {
    alternatives: ['der Teller', 'das Gericht'],
  }),
  noun('gelato', 'il', 'das Eis (Speiseeis)', 'i gelati', 'm', 'dsche-LA-to', 'food', 'A1', 'Un gelato al cioccolato, per favore.', 'Ein Schokoladeneis, bitte.', {
    alternatives: ['das Eis', 'die Eiscreme'],
    grammarNote: 'Gefrorenes Wasser heißt „il ghiaccio“.',
  }),
  adj('buono', 'gut; lecker', 'BUO-no', 'buono, buona, buoni, buone', 'food', 'A1', 'Questa pasta è buonissima!', 'Diese Pasta ist sehr lecker!', {
    alternatives: ['gut', 'lecker'],
    grammarNote: 'Vor männlichen Nomen im Singular meist „buon“: un buon vino. -issimo verstärkt: buonissimo = sehr gut.',
  }),

  // ── Zuhause ──────────────────────────────────────────────────────────────
  noun('casa', 'la', 'das Haus; das Zuhause', 'le case', 'f', 'KA-sa', 'home', 'A1', 'Sono a casa.', 'Ich bin zu Hause.', {
    alternatives: ['das Haus', 'das Zuhause'],
    grammarNote: '„a casa“ = zu Hause / nach Hause – ohne Artikel.',
  }),
  noun('appartamento', "l'", 'die Wohnung', 'gli appartamenti', 'm', 'ap-par-ta-MEN-to', 'home', 'A1', 'Cerco un appartamento in centro.', 'Ich suche eine Wohnung im Zentrum.'),
  noun('camera', 'la', 'das Zimmer', 'le camere', 'f', 'KA-me-ra', 'home', 'A1', 'Vorrei una camera doppia per due notti.', 'Ich hätte gern ein Doppelzimmer für zwei Nächte.', {
    alternatives: ['das Schlafzimmer'],
    grammarNote: 'camera da letto = Schlafzimmer, camera singola/doppia = Einzel-/Doppelzimmer.',
  }),
  noun('cucina', 'la', 'die Küche', 'le cucine', 'f', 'ku-TSCHI-na', 'home', 'A1', 'La cucina italiana è famosa in tutto il mondo.', 'Die italienische Küche ist auf der ganzen Welt berühmt.'),
  noun('bagno', 'il', 'das Bad; die Toilette', 'i bagni', 'm', 'BAN-jo', 'home', 'A1', 'Scusi, dov’è il bagno?', 'Entschuldigung, wo ist die Toilette?', {
    alternatives: ['das Bad', 'die Toilette', 'das Badezimmer'],
  }),
  noun('porta', 'la', 'die Tür', 'le porte', 'f', 'POR-ta', 'home', 'A1', 'Chiudi la porta, per favore.', 'Mach bitte die Tür zu.'),
  noun('finestra', 'la', 'das Fenster', 'le finestre', 'f', 'fi-NÄS-tra', 'home', 'A1', 'La finestra è aperta.', 'Das Fenster ist offen.'),
  noun('letto', 'il', 'das Bett', 'i letti', 'm', 'LÄT-to', 'home', 'A1', 'Vado a letto presto.', 'Ich gehe früh ins Bett.'),
  noun('chiave', 'la', 'der Schlüssel', 'le chiavi', 'f', 'KJA-we', 'home', 'A1', 'Ho dimenticato le chiavi.', 'Ich habe die Schlüssel vergessen.'),
  noun('tavolo', 'il', 'der Tisch', 'i tavoli', 'm', 'TA-wo-lo', 'home', 'A1', 'Un tavolo per quattro, per favore.', 'Einen Tisch für vier, bitte.'),
  noun('sedia', 'la', 'der Stuhl', 'le sedie', 'f', 'SÄ-dja', 'home', 'A1', 'Questa sedia è libera?', 'Ist dieser Stuhl frei?'),

  // ── Zahlen ───────────────────────────────────────────────────────────────
  word('num', 'uno', 'eins', 'U-no', 'basics', 'A1', 'Ho solo un fratello.', 'Ich habe nur einen Bruder.', {
    grammarNote: 'Als Artikel: un, uno, una, un’ – je nach folgendem Wort.',
  }),
  word('num', 'due', 'zwei', 'DU-e', 'basics', 'A1', 'Due caffè, per favore.', 'Zwei Kaffee, bitte.'),
  word('num', 'tre', 'drei', 'tre', 'basics', 'A1', 'Restiamo tre giorni.', 'Wir bleiben drei Tage.'),
  word('num', 'quattro', 'vier', 'KWAT-tro', 'basics', 'A1', 'Siamo in quattro.', 'Wir sind zu viert.'),
  word('num', 'cinque', 'fünf', 'TSCHIN-kwe', 'basics', 'A1', 'Il museo chiude alle cinque.', 'Das Museum schließt um fünf.'),
  word('num', 'sei', 'sechs', 'SÄ-i', 'basics', 'A1', 'Mi sveglio alle sei.', 'Ich wache um sechs auf.', {
    grammarNote: 'Gleich geschrieben wie „sei“ (du bist).',
  }),
  word('num', 'sette', 'sieben', 'SÄT-te', 'basics', 'A1', 'La settimana ha sette giorni.', 'Die Woche hat sieben Tage.'),
  word('num', 'otto', 'acht', 'OT-to', 'basics', 'A1', 'Lavoro otto ore al giorno.', 'Ich arbeite acht Stunden am Tag.'),
  word('num', 'nove', 'neun', 'NO-we', 'basics', 'A1', 'Il treno parte alle nove.', 'Der Zug fährt um neun ab.'),
  word('num', 'dieci', 'zehn', 'DJÄ-tschi', 'basics', 'A1', 'Ci vediamo tra dieci minuti.', 'Wir sehen uns in zehn Minuten.'),
  word('num', 'venti', 'zwanzig', 'WEN-ti', 'basics', 'A1', 'Il biglietto costa venti euro.', 'Die Fahrkarte kostet zwanzig Euro.'),
  word('num', 'cento', 'hundert', 'TSCHÄN-to', 'basics', 'A1', 'Mia nonna ha quasi cento anni.', 'Meine Großmutter ist fast hundert Jahre alt.', {
    alternatives: ['einhundert'],
  }),

  // ── Zeit ─────────────────────────────────────────────────────────────────
  word('adv', 'oggi', 'heute', 'OD-dschi', 'time', 'A1', 'Oggi fa caldo.', 'Heute ist es warm.'),
  word('adv', 'domani', 'morgen', 'do-MA-ni', 'time', 'A1', 'Ci vediamo domani.', 'Wir sehen uns morgen.', {
    grammarNote: '„domani mattina“ = morgen früh. Der Morgen (Tageszeit) heißt „la mattina“.',
  }),
  word('adv', 'ieri', 'gestern', 'JÄ-ri', 'time', 'A1', 'Ieri sono andata al mare.', 'Gestern bin ich ans Meer gefahren.'),
  word('adv', 'adesso', 'jetzt', 'a-DÄS-so', 'time', 'A1', 'Adesso non ho tempo.', 'Jetzt habe ich keine Zeit.', {
    termAlternatives: ['ora'],
    grammarNote: 'Gleichbedeutend: „ora“.',
  }),
  word('adv', 'sempre', 'immer', 'SÄM-pre', 'time', 'A1', 'Arriva sempre in ritardo.', 'Er kommt immer zu spät.'),
  word('adv', 'mai', 'nie', 'MA-i', 'time', 'A1', 'Non bevo mai caffè la sera.', 'Abends trinke ich nie Kaffee.', {
    alternatives: ['niemals', 'jemals'],
    grammarNote: 'Doppelte Verneinung: non + Verb + mai. In Fragen „jemals“: Sei mai stato a Roma?',
  }),
  word('adv', 'presto', 'früh; bald', 'PRÄS-to', 'time', 'A1', 'A presto!', 'Bis bald!', { alternatives: ['früh', 'bald'] }),
  word('adv', 'tardi', 'spät', 'TAR-di', 'time', 'A1', 'È tardi, devo andare.', 'Es ist spät, ich muss gehen.', {
    grammarNote: '„in ritardo“ = verspätet, zu spät (dran).',
  }),
  noun('giorno', 'il', 'der Tag', 'i giorni', 'm', 'DSCHOR-no', 'time', 'A1', 'Lavoro cinque giorni alla settimana.', 'Ich arbeite fünf Tage pro Woche.'),
  noun('settimana', 'la', 'die Woche', 'le settimane', 'f', 'set-ti-MA-na', 'time', 'A1', 'La settimana prossima vado a Napoli.', 'Nächste Woche fahre ich nach Neapel.'),
  noun('mese', 'il', 'der Monat', 'i mesi', 'm', 'ME-se', 'time', 'A1', 'Torno fra un mese.', 'Ich komme in einem Monat zurück.'),
  noun('anno', "l'", 'das Jahr', 'gli anni', 'm', 'AN-no', 'time', 'A1', 'Ho trent’anni.', 'Ich bin dreißig Jahre alt.', {
    grammarNote: 'Alter mit „avere“: Quanti anni hai? – Ho trent’anni.',
  }),
  noun('ora', "l'", 'die Stunde; die Uhrzeit', 'le ore', 'f', 'O-ra', 'time', 'A1', 'Che ore sono?', 'Wie spät ist es?', {
    alternatives: ['die Stunde', 'die Uhrzeit'],
  }),
  noun('mattina', 'la', 'der Morgen; der Vormittag', 'le mattine', 'f', 'mat-TI-na', 'time', 'A1', 'La mattina bevo un caffè.', 'Morgens trinke ich einen Kaffee.', {
    alternatives: ['der Morgen', 'der Vormittag'],
  }),
  noun('sera', 'la', 'der Abend', 'le sere', 'f', 'SE-ra', 'time', 'A1', 'La sera guardo la TV.', 'Abends schaue ich fern.', {
    grammarNote: '„stasera“ = heute Abend.',
  }),
  noun('notte', 'la', 'die Nacht', 'le notti', 'f', 'NOT-te', 'time', 'A1', 'Buona notte!', 'Gute Nacht!'),
  noun('tempo', 'il', 'die Zeit; das Wetter', 'i tempi', 'm', 'TÄM-po', 'time', 'A1', 'Che tempo fa oggi?', 'Wie ist das Wetter heute?', {
    alternatives: ['die Zeit', 'das Wetter'],
    grammarNote: 'Zwei Bedeutungen: „Non ho tempo“ (Ich habe keine Zeit) – „Fa bel tempo“ (Das Wetter ist schön).',
  }),
  noun('fine settimana', 'il', 'das Wochenende', 'i fine settimana', 'm', 'FI-ne set-ti-MA-na', 'time', 'A1', 'Il fine settimana vado in montagna.', 'Am Wochenende fahre ich in die Berge.', {
    termAlternatives: ['weekend'],
    grammarNote: 'Unveränderlich. Umgangssprachlich auch „il weekend“.',
  }),

  // ── Stadt & Reisen ───────────────────────────────────────────────────────
  noun('città', 'la', 'die Stadt', 'le città', 'f', 'tschit-TA', 'city', 'A1', 'Roma è una città bellissima.', 'Rom ist eine wunderschöne Stadt.', {
    grammarNote: 'Endbetonte Nomen sind im Plural unveränderlich.',
  }),
  noun('strada', 'la', 'die Straße', 'le strade', 'f', 'STRA-da', 'city', 'A1', 'Attenzione quando attraversi la strada!', 'Pass auf, wenn du die Straße überquerst!', {
    alternatives: ['der Weg'],
    grammarNote: 'In Adressen meist „via“: Via Roma 12.',
  }),
  noun('piazza', 'la', 'der Platz', 'le piazze', 'f', 'PJAT-tsa', 'city', 'A1', 'Ci vediamo in piazza alle otto.', 'Wir treffen uns um acht auf dem Platz.'),
  noun('negozio', 'il', 'das Geschäft; der Laden', 'i negozi', 'm', 'ne-GO-tsjo', 'shopping', 'A1', 'Il negozio apre alle nove.', 'Der Laden öffnet um neun.', {
    alternatives: ['das Geschäft', 'der Laden'],
  }),
  noun('stazione', 'la', 'der Bahnhof', 'le stazioni', 'f', 'sta-TSJO-ne', 'travel', 'A1', 'La stazione è qui vicino.', 'Der Bahnhof ist hier in der Nähe.', {
    alternatives: ['die Station'],
  }),
  noun('treno', 'il', 'der Zug', 'i treni', 'm', 'TRÄ-no', 'travel', 'A1', 'Il treno è in ritardo.', 'Der Zug hat Verspätung.'),
  noun('aereo', "l'", 'das Flugzeug', 'gli aerei', 'm', 'a-Ä-re-o', 'travel', 'A1', 'Prendo l’aereo per Palermo.', 'Ich fliege nach Palermo.'),
  noun('macchina', 'la', 'das Auto', 'le macchine', 'f', 'MAK-ki-na', 'travel', 'A1', 'Andiamo in macchina.', 'Wir fahren mit dem Auto.', {
    alternatives: ['der Wagen', 'die Maschine'],
    grammarNote: 'Verkehrsmittel mit „in“: in macchina, in treno, in bicicletta – aber „a piedi“ (zu Fuß).',
  }),
  noun('autobus', "l'", 'der Bus', 'gli autobus', 'm', 'AU-to-bus', 'travel', 'A1', 'L’autobus passa ogni dieci minuti.', 'Der Bus kommt alle zehn Minuten.', {
    termAlternatives: ['bus'],
  }),
  noun('biglietto', 'il', 'die Fahrkarte; das Ticket', 'i biglietti', 'm', 'bil-JET-to', 'travel', 'A1', 'Un biglietto per Firenze, per favore.', 'Eine Fahrkarte nach Florenz, bitte.', {
    alternatives: ['die Fahrkarte', 'das Ticket', 'die Eintrittskarte'],
  }),
  noun('albergo', "l'", 'das Hotel', 'gli alberghi', 'm', 'al-BÄR-go', 'travel', 'A1', 'L’albergo è vicino al mare.', 'Das Hotel ist in der Nähe des Meeres.', {
    termAlternatives: ["l'hotel", 'hotel'],
    grammarNote: 'Plural mit „h“: alberghi. Gleichbedeutend: l’hotel.',
  }),
  noun('valigia', 'la', 'der Koffer', 'le valigie', 'f', 'wa-LI-dscha', 'travel', 'A1', 'La mia valigia è troppo pesante.', 'Mein Koffer ist zu schwer.'),
  noun('viaggio', 'il', 'die Reise', 'i viaggi', 'm', 'WJAD-dscho', 'travel', 'A1', 'Buon viaggio!', 'Gute Reise!'),
  noun('mare', 'il', 'das Meer', 'i mari', 'm', 'MA-re', 'nature', 'A1', 'D’estate andiamo al mare.', 'Im Sommer fahren wir ans Meer.'),
  noun('spiaggia', 'la', 'der Strand', 'le spiagge', 'f', 'SPJAD-dscha', 'nature', 'A1', 'Passiamo la giornata in spiaggia.', 'Wir verbringen den Tag am Strand.'),
  noun('montagna', 'la', 'der Berg; das Gebirge', 'le montagne', 'f', 'mon-TAN-ja', 'nature', 'A1', 'In inverno andiamo in montagna.', 'Im Winter fahren wir in die Berge.', {
    alternatives: ['der Berg', 'das Gebirge', 'die Berge'],
  }),
  word('adv', 'vicino', 'in der Nähe; nah', 'wi-TSCHI-no', 'city', 'A1', 'Abito vicino alla stazione.', 'Ich wohne in der Nähe des Bahnhofs.', {
    alternatives: ['nah', 'nahe', 'in der Nähe'],
    grammarNote: 'vicino a + Ort: vicino alla stazione. Als Adjektiv angeglichen: la farmacia è vicina.',
  }),
  word('adv', 'lontano', 'weit (weg)', 'lon-TA-no', 'city', 'A1', 'È lontano da qui?', 'Ist es weit von hier?', {
    alternatives: ['weit', 'weit weg', 'fern'],
  }),
  word('expr', 'a destra', 'rechts; nach rechts', 'a DÄS-tra', 'city', 'A1', 'Al semaforo giri a destra.', 'An der Ampel biegen Sie rechts ab.', {
    alternatives: ['rechts', 'nach rechts'],
  }),
  word('expr', 'a sinistra', 'links; nach links', 'a si-NIS-tra', 'city', 'A1', 'La farmacia è a sinistra.', 'Die Apotheke ist links.', {
    alternatives: ['links', 'nach links'],
  }),
  word('adv', 'dritto', 'geradeaus', 'DRIT-to', 'city', 'A1', 'Vada sempre dritto.', 'Gehen Sie immer geradeaus.', {
    termAlternatives: ['diritto'],
  }),
  word('adv', 'qui', 'hier', 'kwi', 'city', 'A1', 'Abito qui da due anni.', 'Ich wohne seit zwei Jahren hier.', {
    termAlternatives: ['qua'],
    grammarNote: '„qui“ und „qua“ werden ohne Akzent geschrieben.',
  }),

  // ── Eigenschaften ────────────────────────────────────────────────────────
  adj('grande', 'groß', 'GRAN-de', 'grande, grande, grandi, grandi', 'basics', 'A1', 'Milano è una città grande.', 'Mailand ist eine große Stadt.', {
    grammarNote: 'Adjektive auf -e haben nur zwei Formen: grande / grandi.',
  }),
  adj('piccolo', 'klein', 'PIK-ko-lo', 'piccolo, piccola, piccoli, piccole', 'basics', 'A1', 'Abito in un piccolo paese.', 'Ich wohne in einem kleinen Dorf.'),
  adj('bello', 'schön', 'BÄL-lo', 'bello, bella, belli, belle', 'basics', 'A1', 'Che bella giornata!', 'Was für ein schöner Tag!', {
    alternatives: ['hübsch'],
    grammarNote: 'Vor dem Nomen wie der Artikel: bel tempo, bell’albergo, bei ragazzi, begli occhi.',
  }),
  adj('brutto', 'hässlich; schlecht (Wetter)', 'BRUT-to', 'brutto, brutta, brutti, brutte', 'basics', 'A1', 'Oggi fa brutto tempo.', 'Heute ist schlechtes Wetter.', {
    alternatives: ['hässlich', 'schlecht'],
  }),
  adj('nuovo', 'neu', 'NUO-wo', 'nuovo, nuova, nuovi, nuove', 'basics', 'A1', 'Ho una macchina nuova.', 'Ich habe ein neues Auto.'),
  adj('vecchio', 'alt', 'WÄK-kjo', 'vecchio, vecchia, vecchi, vecchie', 'basics', 'A1', 'Questa casa è molto vecchia.', 'Dieses Haus ist sehr alt.', {
    grammarNote: 'Für Menschen höflicher: anziano (älter, betagt).',
  }),
  adj('giovane', 'jung', 'DSCHO-wa-ne', 'giovane, giovane, giovani, giovani', 'people', 'A1', 'Mia sorella è più giovane di me.', 'Meine Schwester ist jünger als ich.'),
  adj('caldo', 'warm; heiß', 'KAL-do', 'caldo, calda, caldi, calde', 'nature', 'A1', 'Il caffè è troppo caldo.', 'Der Kaffee ist zu heiß.', {
    alternatives: ['warm', 'heiß'],
    grammarNote: 'Wetter: fa caldo (es ist warm). Person: ho caldo (mir ist warm).',
  }),
  adj('freddo', 'kalt', 'FRED-do', 'freddo, fredda, freddi, fredde', 'nature', 'A1', 'L’acqua del mare è fredda.', 'Das Meerwasser ist kalt.', {
    grammarNote: 'fa freddo = es ist kalt; ho freddo = mir ist kalt.',
  }),
  adj('facile', 'leicht; einfach', 'FA-tschi-le', 'facile, facile, facili, facili', 'study', 'A1', 'L’esercizio è facile.', 'Die Übung ist leicht.', {
    alternatives: ['leicht', 'einfach'],
    grammarNote: 'Betonung auf der ersten Silbe: FA-ci-le.',
  }),
  adj('difficile', 'schwierig; schwer', 'dif-FI-tschi-le', 'difficile, difficile, difficili, difficili', 'study', 'A1', 'La grammatica non è difficile.', 'Die Grammatik ist nicht schwierig.', {
    alternatives: ['schwierig', 'schwer'],
  }),
  adj('caro', 'teuer; lieb', 'KA-ro', 'caro, cara, cari, care', 'shopping', 'A1', 'Questo ristorante è troppo caro.', 'Dieses Restaurant ist zu teuer.', {
    alternatives: ['teuer', 'lieb'],
    grammarNote: 'Im Brief: „Cara Giulia“ (Liebe Giulia).',
  }),
  adj('stanco', 'müde', 'STAN-ko', 'stanco, stanca, stanchi, stanche', 'feelings', 'A1', 'Stasera sono molto stanca.', 'Heute Abend bin ich sehr müde.', {
    grammarNote: 'Plural mit „h“: stanchi, stanche.',
  }),
  adj('contento', 'froh; zufrieden', 'kon-TÄN-to', 'contento, contenta, contenti, contente', 'feelings', 'A1', 'Sono contento di vederti.', 'Ich freue mich, dich zu sehen.', {
    alternatives: ['froh', 'zufrieden', 'glücklich'],
  }),
  adj('pronto', 'fertig; bereit', 'PRON-to', 'pronto, pronta, pronti, pronte', 'basics', 'A1', 'La cena è pronta!', 'Das Abendessen ist fertig!', {
    alternatives: ['fertig', 'bereit'],
    grammarNote: 'Am Telefon: „Pronto?“ = Hallo?',
  }),
  adj('aperto', 'geöffnet; offen', 'a-PÄR-to', 'aperto, aperta, aperti, aperte', 'shopping', 'A1', 'La farmacia è aperta anche la domenica.', 'Die Apotheke ist auch sonntags geöffnet.', {
    alternatives: ['offen', 'geöffnet'],
  }),
  adj('chiuso', 'geschlossen', 'KJU-so', 'chiuso, chiusa, chiusi, chiuse', 'shopping', 'A1', 'Il museo è chiuso il lunedì.', 'Das Museum ist montags geschlossen.', {
    alternatives: ['zu'],
  }),
  adj('libero', 'frei', 'LI-be-ro', 'libero, libera, liberi, libere', 'basics', 'A1', 'Scusi, è libero questo posto?', 'Entschuldigung, ist dieser Platz frei?', {
    grammarNote: 'tempo libero = Freizeit.',
  }),
  adj('importante', 'wichtig', 'im-por-TAN-te', 'importante, importante, importanti, importanti', 'work', 'A1', 'Domani ho una riunione importante.', 'Morgen habe ich eine wichtige Besprechung.'),

  // ── Arbeit & Studium ─────────────────────────────────────────────────────
  noun('lavoro', 'il', 'die Arbeit', 'i lavori', 'm', 'la-WO-ro', 'work', 'A1', 'Che lavoro fai?', 'Was machst du beruflich?', {
    alternatives: ['der Job', 'die Stelle', 'der Beruf'],
  }),
  noun('ufficio', "l'", 'das Büro', 'gli uffici', 'm', 'uf-FI-tscho', 'work', 'A1', 'Il mio ufficio è al terzo piano.', 'Mein Büro ist im dritten Stock.'),
  noun('riunione', 'la', 'die Besprechung; die Sitzung', 'le riunioni', 'f', 'rju-NJO-ne', 'work', 'A2', 'La riunione comincia alle dieci.', 'Die Besprechung beginnt um zehn.', {
    alternatives: ['die Besprechung', 'die Sitzung', 'das Meeting', 'die Versammlung'],
  }),
  noun('collega', 'il', 'der Kollege', 'i colleghi', 'm', 'kol-LÄ-ga', 'work', 'A2', 'Il mio collega è molto simpatico.', 'Mein Kollege ist sehr sympathisch.', {
    grammarNote: 'Weiblich: la collega, le colleghe. Plural mit „h“.',
  }),
  noun('università', "l'", 'die Universität', 'le università', 'f', 'u-ni-wer-si-TA', 'study', 'A1', 'Studio all’università di Bologna.', 'Ich studiere an der Universität Bologna.', {
    alternatives: ['die Uni', 'die Hochschule'],
  }),
  noun('studente', 'lo', 'der Student', 'gli studenti', 'm', 'stu-DÄN-te', 'study', 'A1', 'Lo studente prepara l’esame.', 'Der Student bereitet sich auf die Prüfung vor.', {
    alternatives: ['der Schüler'],
    grammarNote: '„lo“ vor s + Konsonant. Weiblich: la studentessa.',
  }),
  noun('lezione', 'la', 'die Unterrichtsstunde; die Vorlesung', 'le lezioni', 'f', 'le-TSJO-ne', 'study', 'A1', 'La lezione finisce a mezzogiorno.', 'Der Unterricht endet um zwölf Uhr mittags.', {
    alternatives: ['die Lektion', 'der Unterricht', 'die Stunde', 'die Vorlesung'],
  }),
  noun('esame', "l'", 'die Prüfung', 'gli esami', 'm', 'e-SA-me', 'study', 'A1', 'Domani ho un esame di storia.', 'Morgen habe ich eine Geschichtsprüfung.', {
    alternatives: ['das Examen'],
  }),
  noun('libro', 'il', 'das Buch', 'i libri', 'm', 'LI-bro', 'study', 'A1', 'Sto leggendo un libro interessante.', 'Ich lese gerade ein interessantes Buch.'),
  noun('parola', 'la', 'das Wort', 'le parole', 'f', 'pa-RO-la', 'study', 'A1', 'Come si scrive questa parola?', 'Wie schreibt man dieses Wort?'),
  noun('lingua', 'la', 'die Sprache; die Zunge', 'le lingue', 'f', 'LIN-gwa', 'study', 'A1', 'Parlo tre lingue.', 'Ich spreche drei Sprachen.', {
    alternatives: ['die Sprache', 'die Zunge'],
  }),
  noun('domanda', 'la', 'die Frage', 'le domande', 'f', 'do-MAN-da', 'communication', 'A1', 'Posso fare una domanda?', 'Darf ich eine Frage stellen?', {
    grammarNote: 'Auch: der Antrag (fare domanda = einen Antrag stellen).',
  }),
  noun('risposta', 'la', 'die Antwort', 'le risposte', 'f', 'ris-POS-ta', 'communication', 'A1', 'Aspetto ancora una risposta.', 'Ich warte noch auf eine Antwort.'),

  // ── Freizeit ─────────────────────────────────────────────────────────────
  noun('musica', 'la', 'die Musik', null, 'f', 'MU-si-ka', 'leisure', 'A1', 'Ascolto musica ogni giorno.', 'Ich höre jeden Tag Musik.'),
  noun('film', 'il', 'der Film', 'i film', 'm', 'film', 'leisure', 'A1', 'Il film comincia alle nove.', 'Der Film beginnt um neun.', {
    grammarNote: 'Fremdwörter sind im Plural unveränderlich: i film.',
  }),
  noun('cinema', 'il', 'das Kino', 'i cinema', 'm', 'TSCHI-ne-ma', 'leisure', 'A1', 'Andiamo al cinema stasera?', 'Gehen wir heute Abend ins Kino?', {
    grammarNote: 'Maskulin trotz -a (Kurzform von „cinematografo“), Plural unveränderlich.',
  }),
  noun('sport', 'lo', 'der Sport', 'gli sport', 'm', 'sport', 'leisure', 'A1', 'Faccio sport tre volte alla settimana.', 'Ich treibe dreimal pro Woche Sport.'),
  noun('vacanza', 'la', 'der Urlaub; die Ferien', 'le vacanze', 'f', 'wa-KAN-tsa', 'leisure', 'A1', 'Ad agosto vado in vacanza.', 'Im August fahre ich in den Urlaub.', {
    alternatives: ['der Urlaub', 'die Ferien'],
    grammarNote: 'Meist im Plural: le vacanze estive (die Sommerferien).',
  }),
  noun('festa', 'la', 'das Fest; die Party', 'le feste', 'f', 'FÄS-ta', 'leisure', 'A1', 'Sabato facciamo una festa.', 'Am Samstag feiern wir eine Party.', {
    alternatives: ['das Fest', 'die Party', 'der Feiertag', 'die Feier'],
  }),
  noun('regalo', 'il', 'das Geschenk', 'i regali', 'm', 're-GA-lo', 'leisure', 'A1', 'Questo è un regalo per te.', 'Das ist ein Geschenk für dich.'),

  // ── Einkaufen ────────────────────────────────────────────────────────────
  noun('prezzo', 'il', 'der Preis', 'i prezzi', 'm', 'PRÄT-tso', 'shopping', 'A1', 'Il prezzo è giusto.', 'Der Preis ist angemessen.'),
  noun('soldi', 'i', 'das Geld', null, 'm', 'SOL-di', 'shopping', 'A1', 'Non ho abbastanza soldi.', 'Ich habe nicht genug Geld.', {
    grammarNote: 'Im Italienischen ein Plural: i soldi.',
  }),
  noun('mercato', 'il', 'der Markt', 'i mercati', 'm', 'mer-KA-to', 'shopping', 'A1', 'Il sabato c’è il mercato in piazza.', 'Samstags ist Markt auf dem Platz.'),
  noun('supermercato', 'il', 'der Supermarkt', 'i supermercati', 'm', 'su-per-mer-KA-to', 'shopping', 'A1', 'Il supermercato è aperto fino alle nove.', 'Der Supermarkt hat bis neun Uhr geöffnet.'),
  noun('taglia', 'la', 'die Größe (Kleidung)', 'le taglie', 'f', 'TAL-ja', 'shopping', 'A2', 'Avete questa giacca in un’altra taglia?', 'Haben Sie diese Jacke in einer anderen Größe?', {
    alternatives: ['die Größe', 'die Kleidergröße'],
    grammarNote: 'Schuhgröße heißt „il numero“.',
  }),

  // ── Körper & Gesundheit ──────────────────────────────────────────────────
  noun('testa', 'la', 'der Kopf', 'le teste', 'f', 'TÄS-ta', 'body', 'A1', 'Ho mal di testa.', 'Ich habe Kopfschmerzen.', {
    grammarNote: 'avere mal di … = Schmerzen haben: mal di pancia (Bauchschmerzen).',
  }),
  noun('mano', 'la', 'die Hand', 'le mani', 'f', 'MA-no', 'body', 'A1', 'Lavati le mani prima di mangiare.', 'Wasch dir vor dem Essen die Hände.', {
    irregular: true,
    grammarNote: 'Feminin trotz -o, unregelmäßiger Plural: le mani.',
  }),
  noun('medico', 'il', 'der Arzt', 'i medici', 'm', 'MÄ-di-ko', 'body', 'A1', 'Devo andare dal medico.', 'Ich muss zum Arzt gehen.', {
    alternatives: ['der Doktor', 'die Ärztin'],
    grammarNote: 'Zu Personen mit „da“: dal medico (zum Arzt).',
  }),
  noun('farmacia', 'la', 'die Apotheke', 'le farmacie', 'f', 'far-ma-TSCHI-a', 'body', 'A1', 'C’è una farmacia qui vicino?', 'Gibt es hier in der Nähe eine Apotheke?'),

  // ── Natur & Wetter ───────────────────────────────────────────────────────
  noun('sole', 'il', 'die Sonne', 'i soli', 'm', 'SO-le', 'nature', 'A1', 'Oggi c’è il sole.', 'Heute scheint die Sonne.', {
    grammarNote: 'Maskulin im Italienischen: il sole.',
  }),
  noun('pioggia', 'la', 'der Regen', 'le piogge', 'f', 'PJOD-dscha', 'nature', 'A1', 'Domani è prevista pioggia.', 'Für morgen ist Regen angesagt.', {
    grammarNote: 'Verb: piovere – piove (es regnet).',
  }),

  // ── Kommunikation ────────────────────────────────────────────────────────
  noun('telefono', 'il', 'das Telefon', 'i telefoni', 'm', 'te-LÄ-fo-no', 'communication', 'A1', 'Ti chiamo al telefono più tardi.', 'Ich rufe dich später an.', {
    alternatives: ['das Handy'],
    grammarNote: 'Handy: il cellulare / il telefonino.',
  }),
  noun('messaggio', 'il', 'die Nachricht', 'i messaggi', 'm', 'mes-SAD-dscho', 'communication', 'A1', 'Ti mando un messaggio quando arrivo.', 'Ich schicke dir eine Nachricht, wenn ich ankomme.', {
    alternatives: ['die SMS', 'die Botschaft'],
  }),
]
