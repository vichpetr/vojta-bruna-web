# BT-ADM-17, 18 a 21 — konfigurátor a příjem poptávek

Schválený rozsah: závaží i ARCAN, bez veřejných cen, výstupem je nezávazná
poptávka. Uchování neúspěšných poptávek: 12 měsíců od uzavření (potvrzeno
uživatelem v tomto chatu). Poptávky se nepropojují automaticky se zákazníky.

## Datový tok

Formuláře → validace/Turnstile → transakční zápis poptávky a události do D1 →
interní e-mail s odkazem do administrace → potvrzení zákazníkovi. Chyba pošty
nezpůsobí ztrátu již uložené poptávky. V časové ose je chyba interního e-mailu.
`submissionId` je náhodné UUID jedné poptávky; opakování stejného podání vrací
úspěch bez dalšího zápisu nebo e-mailů. Po úspěchu běžné formuláře přidělí nové UUID.
Konfigurátor po úspěchu zablokuje další odeslání stejné sestavy.

Preview má samostatnou databázi `brutech-crm-preview` a
`CONTACT_EMAILS_ENABLED=false`. Skutečně ukládá testovací poptávky, neposílá poštu.
Nevkládat do něj osobní údaje skutečných zákazníků. Build `npm run build:preview`
používá veřejný testovací sitekey Turnstile podle dokumentace
https://developers.cloudflare.com/turnstile/troubleshooting/testing/ . Veřejné JSON/HTML konfigurátoru
obsahuje pouze názvy a ID voleb, řadu hmotností a vybrané hodnoty; sazby ani ceny
se neposílají do prohlížeče. Server ověřuje sestavu proti aktuálním sazbám.

## Atribuce

Rozšíření souhlasu používá novou verzi `brutech-analytics-v2`, aby dřívější souhlas
s měřením GA4 nebyl automaticky považován za souhlas s přiřazením kampaně k CRM.
Po povolení analytiky se v sessionStorage uchovává první a poslední zdroj na
30 minut, nejdéle do zavření karty. Odmítnutí nebo odvolání jej odstraní. Při
podání bez souhlasu server atribuci ignoruje, i kdyby byla připojena k payloadu.
Povolena jsou pouze `src` a UTM označení s omezenou délkou a znaky; bez referreru,
celé landing URL a reklamních identifikátorů. Do GA4 se neposílá obsah formuláře.

Atribuce v CRM včetně source_id se maže nejpozději po 12 měsících od uložení.
Odvolání v prohlížeči zamezí dalšímu sběru; výmaz dříve uložené atribuce lze
vyžádat u správce. sessionStorage v jiné kartě se zkontroluje při změně souhlasu
přes storage event a opětovné načtení existujícího modulu analytiky.

## Retence

Migrace 0003 doplní datum uzavření odmítnuté poptávky; při opětovném otevření se
vymaže, při dalším odmítnutí začne nové období. U existujících odmítnutých záznamů
se použije updated_at. Denní cron před souhrnem připomínek odstraní staré odmítnuté
poptávky, jejich události a nepřijaté nabídky v jedné transakci. Poptávku s přijatou
nabídkou nebo historickým accepted_at neodstraní. Samostatné zákaznické karty a
přijaté zakázky se řídí vlastními účely, nejsou tímto úklidem mazány.

Preview nemá cron. Před produkčním nasazením aplikovat migraci 0003; produkční
migrace ani purge nebyly součástí tohoto úkolu. E-mailové kopie a samostatně
vyčleněné podklady k právním nárokům se musí řešit provozně — tento kód nemá přístup
k mazání schránky ani nemůže zaručit výmaz exportů/záloh u jejich poskytovatelů.

## Právní podklady a hranice ověření

Paragrafiq otevřen pro datum 14. 11. 2026:
- GDPR čl. 5, 6, 13, 17 a 21: https://www.paragrafiq.cz/predpisy/eu/32016R0679
- zákon 127/2005 Sb., § 89: https://www.paragrafiq.cz/sb/2005/127#par_89
- Cloudflare DPA, zejména část 6: https://www.cloudflare.com/cloudflare-customer-dpa/

Paragrafiq vrací GDPR jako informativní konsolidované znění od 4. 5. 2016 a
neověřuje platnost EU aktu k požadovanému dni. Pokusy otevřít rozhodný text
přímo v EUR-Lex byly přesměrovány na přehled Úředního věstníku; přímé potvrzení
aktuálního závazného znění tak zůstává omezením tohoto ověření. Judikatura nebyla
zkoumána. Jde o implementační podklad, nikoliv potvrzení celkové právní shody.

Použití čl. 6 odst. 1 písm. b) pro vlastní poptávku fyzické osoby a písm. f)
pro komunikaci se zástupcem firmy a omezené uchování je aplikace přečtených zdrojů
na popsaný provoz. Oprávněný zájem: návaznost předchozího jednání na žádost
zákazníka a ochrana práv, nikoliv nevyžádané oslovení. Minimalizace: pouze obchodní
kontakt a zadání, omezený přístup, bez citlivých údajů, 12 měsíců, možnost námitky.
12 měsíců je provozní rozhodnutí správce, nikoliv zákonem předepsaná lhůta.
Skutečné zpracovatelské smlouvy a účetní retenční povinnosti nebyly nově auditovány.
