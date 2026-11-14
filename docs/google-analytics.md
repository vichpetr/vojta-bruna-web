# Google Analytics 4 – BRUTECH

## Produkční služba

Účet: Petr Vích weby (278984745). Služba: bru-tech.cz (564331524). Webový stream: BRUTECH web (16342604681), https://bru-tech.cz. Měřicí ID: **G-7NBRFN0CR5**.

Služba byla založena 14. 11. 2026 s českým časovým pásmem a měnou CZK. Vylepšené měření je vypnuté, Google Signals nejsou aktivované a generate_lead je klíčovou událostí bez výchozí peněžní hodnoty, počítanou jednou za událost. Retence dat událostí: 2 měsíce.

## Aktivace

1. V účtu vlastníka vytvořit službu GA4 a webový stream pro https://bru-tech.cz, časové pásmo Praha, měna CZK. Přidělit přístup správci kampaní.
2. Ve streamu vypnout **Vylepšené měření** (zejména automatické interakce s formuláři). Google tag posílá page_view při konfiguraci; implementace posílá vlastní generate_lead a contact_click. Samostatné ruční page_view se neposílá, aby nevznikaly duplicity. Google Signals a personalizace reklam jsou v kódu vypnuté. Reklamní souhlasy zůstávají denied.
3. Nastavit uchovávání dat událostí na 2 měsíce. Nastavení provést v GA4; kód ho nemůže vynutit. Před aktivací ověřit nastavení zpracování údajů a smluvní podmínky služby vlastníkem účtu.
4. Nastavit `PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX` v prostředí **sestavení** webu (lokálně `.env`, CI proměnná před `npm run build`). Jde o veřejné ID, nikoli tajný klíč. Změna vyžaduje nový build. Výchozí veřejné ID G-7NBRFN0CR5 je součástí komponenty Analytics. Prázdná či neplatná explicitní hodnota vypne lištu i Google tag. Případné produkční nasazení je samostatný krok.
5. V GA4 označit `generate_lead` jako klíčovou událost. `contact_click` ponechat jako pomocnou událost: kliknutí neprokazuje uskutečněný hovor či odeslaný e-mail.
6. Pro Google Ads propojit příslušný účet s GA4 a případný import generate_lead provést jen jednou, aby nevznikaly duplicitní konverze. Tato implementace nepovoluje reklamní cookies ani remarketing.

## Co se měří

| Událost | Spuštění | Parametry |
| --- | --- | --- |
| page_view | Jednou při načtení veřejné stránky po souhlasu | URL s povolenými UTM, pouze doména odkazujícího webu, název stránky |
| generate_lead | Pouze po úspěšné odpovědi API formuláře | form_name: contact nebo product_quote |
| contact_click | Kliknutí na tel: či mailto: | contact_method: phone nebo email |

Obsah formulářů, adresy kontaktů ani tokeny nabídek se neposílají. Administrace a soukromé nabídky mají vlastní layout; klient navíc blokuje cesty /admin a /nabidka. Query parametry kromě šesti UTM se odstraňují. UTM musí mít 1–100 znaků z A–Z, a–z, číslic, tečky, podtržítka, pomlčky či vlnovky. Nepoužívat v nich osobní údaje. Reklamní click ID se neposílají; pro kampaně používat explicitní UTM i při zapnutém auto-taggingu reklamní platformy.

Používáme basic consent mode: před souhlasem ani při odmítnutí se Google tag nenačítá a události se neposílají. Odvolání souhlasu zablokuje měření, smaže dostupné GA cookies a obnoví stránku; změna v jiné kartě se také promítne. Volba má platnost 180 dnů. Při zablokovaném localStorage měření zůstává vypnuté. Historické události se zpětně nedoplňují. Odmítnuté návštěvy a adblockery proto v GA4 nebudou a výsledky nelze zaměňovat za počet zákazníků či tržby.

## Kampaně a vyhodnocování

Příklad odkazu pro placenou reklamu:

`https://bru-tech.cz/?utm_source=facebook&utm_medium=paid_social&utm_campaign=schodiste_2026_11&utm_content=video_a`

Držet názvy malými písmeny bez mezer a diakritiky. `source` označuje platformu, `medium` kanál (cpc, paid_social, email, referral), `campaign` konkrétní kampaň a `content` variantu kreativy. Nepřidávat UTM na interní odkazy. Stávající přesměrování /go/<slug> již předávají UTM ze správy zdrojů a s GA4 spolupracují.

V přehledu **Akvizice návštěvnosti** porovnávat Zdroj / médium relace a Kampaň relace, počet relací, generate_lead a míru klíčových událostí relace. Pro form_name a contact_method založit vlastní dimenze s rozsahem Událost. Pro srovnání reklamních variant založit průzkum podle manuálního obsahu reklamy relace. Cena za poptávku vyžaduje náklady z reklamních systémů; tržby a kvalita zakázky se z těchto událostí nezjistí.

## Ověření před nasazením

- S explicitně prázdným ID se lišta ani tag nezobrazí.
- S testovacím ID a čistým úložištěm se zobrazí lišta, ale žádný požadavek na Google.
- Odmítnutí i obnovení stránky nezpustí tag. Povolení načte tag pouze jednou a odešle jeden page_view.
- Testovat UTM odkaz v GA4 Realtime / Tag Assistant; běžné přehledy mají zpoždění.
- Úspěšný formulář musí odeslat jeden generate_lead; chyba API, neplatný formulář ani samotné kliknutí na odeslání žádný.
- Testovat telefon, e-mail, odvolání souhlasu, další kartu a mobilní šířku 375 px.
- Testy `tests/analytics.spec.ts` mockují Google tag i API; ověřují chování klienta, nikoli doručení do skutečné služby GA4. Spustit s `PUBLIC_GA_MEASUREMENT_ID=G-TEST123 npx playwright test tests/analytics.spec.ts`.


## Produkční ověření 14. 11. 2026

Nasazeno na bru-tech.cz přes Worker vojta-bruna-web, finální verze `73131a78-87e4-420a-bd41-41bd89fa182e` (zdrojový commit `89b3825`). Veřejné měřicí ID je součástí sestavení a lze ho přepsat build proměnnou.

- Živý formulář přijal jednu označenou poptávku „TEST GA4 - nevyřizovat“ a zobrazil potvrzení úspěchu. Test poslal běžný e-mail provozovateli a potvrzení na testovací kontakt; nešlo o obchodní poptávku.
- V GA4 Realtime služby 564331524 byla viditelná 1 událost `generate_lead`, současně 1 klíčová událost; rozkliknutý `form_name` měl hodnotu `contact` s počtem 1.
- Parametr `page_location` v GA4 obsahoval testovací URL s `utm_source=codex_qa`, `utm_medium=test`, `utm_campaign=ga4_live_20261114`. Zpracování zdrojových dimenzí běžných akvizičních přehledů má zpoždění; při testu nebylo vydáváno za ověřené.
- Při první verzi živý Google tag poslal dva page_view při jediném načtení. Odstraněno ruční posílání page_view, tag jej nyní posílá přes config. Závěrečná návštěva `utm_campaign=ga4_final_20261114` prokazatelně odeslala právě jeden požadavek collect s `en=page_view`, `tid=G-7NBRFN0CR5` a úplnou testovací UTM URL.
- Produkční build, 19 unit testů a 6 testů v Chrome prošly. Typová kontrola bez chyb. Prohlížečové testy ověřily souhlas, odmítnutí, odvolání, URL filtraci, kontakt a konverzi při úspěchu oproti chybě API.
- Při nasazení zachována mezitím sloučená hlavní větev s CRM připomínkami. Její nutná aditivní migrace 0002 byla aplikována na produkční brutech-crm před finálním nasazením.

Testovací návštěvy `codex_qa / test` ani testovací poptávku nezahrnovat do výsledků skutečných kampaní. Produktový formulář používá stejnou funkci trackLead; samostatná skutečná produktová poptávka nebyla odesílána.

PR #43 obsahuje nasazené změny; do jeho sloučení nejsou na hlavní větvi. Další nasazení samotné hlavní větve by analytiku odstranilo.
