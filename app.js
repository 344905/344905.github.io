    (async function () {
      'use strict';

      /**
       * XSS-skydd för alla dynamiska strängar som renderas i HTML
       */
      function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      /**
       * Svensk decimalhantering: stödjer både komma ("12,5") och punkt ("12.5")
       */
      function parseWeightNumber(raw) {
        if (raw === null || raw === undefined) return NaN;
        const cleaned = String(raw).trim().replace(',', '.');
        if (cleaned === '' || cleaned === '-' || cleaned === '.') return NaN;
        const num = Number(cleaned);
        return Number.isFinite(num) ? num : NaN;
      }

      function parseRepsNumber(raw) {
        if (raw === null || raw === undefined) return NaN;
        const cleaned = String(raw).trim().replace(',', '.');
        if (cleaned === '') return NaN;
        const num = Number(cleaned);
        return Number.isFinite(num) ? num : NaN;
      }

      function formatDisplayWeight(raw) {
        if (raw === null || raw === undefined) return '';
        const trimmed = String(raw).trim();
        if (trimmed === '') return '';
        const num = parseWeightNumber(trimmed);
        if (Number.isNaN(num)) return trimmed;
        return String(num).replace('.', ',');
      }

      function isBodyweightExercise(exercise) {
        if (!exercise) return false;
        if (exercise.bodyweight === true) return true;
        if (!exercise.bankId) return false;
        const bankItem = EXERCISE_BANK.find(function (item) { return item.id === exercise.bankId; });
        return !!(bankItem && bankItem.bodyweight === true);
      }

      function normalizeSavedWeight(raw, exercise) {
        const trimmed = raw === null || raw === undefined ? '' : String(raw).trim();
        if (trimmed === '') return isBodyweightExercise(exercise) ? '0' : '';
        const parsed = parseWeightNumber(trimmed);
        if (Number.isNaN(parsed)) return isBodyweightExercise(exercise) ? '0' : '';
        if (parsed === 0) return '0';
        if (parsed < 0) return isBodyweightExercise(exercise) ? '0' : '';
        return formatDisplayWeight(parsed);
      }

      /**
       * 24-timmars datum- och tidsformatering (sv-SE, hour12: false)
       */
      function format24hDateAndTime(timestampMs) {
        const d = new Date(timestampMs);
        const dateStr = new Intl.DateTimeFormat('sv-SE', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(d);
        const timeStr = new Intl.DateTimeFormat('sv-SE', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).format(d);
        return { dateStr, timeStr };
      }

      function formatMMSS(totalSeconds) {
        const sec = Math.max(0, Math.ceil(totalSeconds));
        const mins = Math.floor(sec / 60);
        const rem = sec % 60;
        return String(mins).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
      }

      function formatElapsedMMSS(totalSeconds) {
        const sec = Math.max(0, Math.floor(totalSeconds));
        const hrs = Math.floor(sec / 3600);
        const mins = Math.floor((sec % 3600) / 60);
        const rem = sec % 60;
        if (hrs > 0) {
          return String(hrs).padStart(2, '0') + ':' + String(mins).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
        }
        return String(mins).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
      }

      function formatRestHuman(seconds) {
        if (seconds <= 0) return '0 s';
        if (seconds % 60 === 0) {
          return (seconds / 60) + ' min';
        }
        if (seconds > 60) {
          return Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s';
        }
        return seconds + ' s';
      }

      const EXERCISE_BANK = [
        { id:'bank-bench-press', category:'Bröst', name:'Bänkpress', english:'Barbell Bench Press', evidence:'★★★★★', evidenceScore:5, evidenceText:'Stort underlag av RCT och metaanalyser för styrka och bröstvolym.', settings:'Ligg på plan bänk med ögonen under stången, fötterna i golvet och grepp strax utanför axelbredd. Dra skulderbladen bakåt och nedåt mot bänken. Använd säkerhetsstöd eller passare.', execution:'Sänk stången på cirka 2 sekunder till nedre bröstet med armbågarna 45–70° från kroppen. Pressa upp och lätt bakåt till raka armar.', feeling:'Djup stretch över bröstkorgen i botten och tryck mot mitten på vägen upp.', mistake:'Skulderbladen släpper eller stången studsar mot bröstet.', primary:'Stora bröstmuskeln (Pectoralis major).', secondary:'Triceps, främre axlar.', setsReps:'3–4 set × 6–10 reps', restSeconds:150 },
        { id:'bank-incline-db-press', category:'Bröst', name:'Lutande hantelpress', english:'Incline Dumbbell Press', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Mindre studier stöder övre brösttillväxt vid cirka 30° lutning.', settings:'Bänk i cirka 30°. Pressas rakt uppåt.', execution:'Starta vid övre bröstet, vinkla armbågarna lätt och pressa upp utan att slå ihop hantlarna.', feeling:'Spänning och stretch i övre bröstet under nyckelbenen.', mistake:'Bänken är för brant, så att främre axeln tar över.', primary:'Övre bröstmuskeln (Pectoralis major, clavicular head).', secondary:'Främre axlar, triceps.', setsReps:'3–4 set × 8–12 reps', restSeconds:105 },
        { id:'bank-cable-fly', category:'Bröst', name:'Kabelcross', english:'Cable Flyes', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Stark biomekanik och EMG-stöd, men få stora långtidsstudier.', settings:'Kablar i brösthöjd eller högre läge. Förs ihop i en båge framför kroppen.', execution:'Steg framåt för konstant spänning, håll armbågarna lätt böjda och håll 1 sekund i toppen.', feeling:'Klämkänsla i bröstet och kontrollerad stretch i bottenläget.', primary:'Stora bröstmuskeln.', secondary:'Främre axlar, biceps.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-lat-pulldown', category:'Rygg – Lats', name:'Latsdrag', english:'Lat Pulldown', evidence:'★★★★☆', evidenceScore:4, evidenceText:'Välstuderad kring greppbredd och aktivering. EMG visar liknande latsaktivitet för smalt, medelbrett och brett överhandsgrepp.', settings:'Högt kabelfäste och medelbrett överhandsgrepp, cirka 1,5 × axelbredd. Lås låren under kudden och sträck armarna helt. Saknas sits: sitt på en bänk eller stå på knä under kabeln.', execution:'Luta dig lätt bakåt (10–20°), sänk axlarna och dra stången mot övre bröstet. Släpp upp på 2–3 sekunder till full stretch.', feeling:'Bred dragkänsla längs ryggens sidor och lång stretch i toppen.', mistake:'Överkroppen kastas bakåt.', primary:'Breda ryggmuskeln (Latissimus dorsi).', secondary:'Biceps, mellersta ryggen, underarmar.', setsReps:'3–4 set × 8–12 reps', restSeconds:105 },
        { id:'bank-pullups', category:'Rygg – Lats', name:'Chins / Pull-ups', english:'Chin-ups / Pull-ups', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Stark praktisk grund och EMG-/styrkestudier, färre stora MRI-jämförelser.', settings:'Häng i räcket med raka armar och lätt spänd bål. Överhandsgrepp strax utanför axelbredd betonar lats mer, underhandsgrepp biceps mer.', execution:'Dra först ned skulderbladen och dra sedan armbågarna mot höfterna tills hakan är över räcket. Sänk på 2–3 sekunder. Klarar du färre än 5: använd gummiband. Klarar du 3 × 10: lägg till vikt.', feeling:'Arbete i hela övre ryggen och längs sidorna, med stretch i latsen i botten.', mistake:'Gung eller halva repetitioner.', primary:'Lats, övre rygg.', secondary:'Biceps, bål, greppstyrka.', setsReps:'3–4 set × 5–10 reps', restSeconds:120, bodyweight:true },
        { id:'bank-straight-arm-pulldown', category:'Rygg – Lats', name:'Raka latsdrag i kabel', english:'Straight-Arm Pulldown', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'God biomekanik för latsisolering, saknar stora långtidsstudier.', settings:'Högsta kabelfästet. Nästan raka armar och bågformad nedåtdragning.', execution:'Steg bakåt, håll mikroböj i armarna och tryck stången mot låren.', feeling:'Isolerad spänning i latsen utan att biceps tar över.', primary:'Breda ryggmuskeln.', secondary:'Triceps långa huvud, bål.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-barbell-row', category:'Rygg – Helrygg', name:'Skivstångsrodd', english:'Barbell Bent-Over Row', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'God EMG-data och biomekanik, få direktjämförande MRI-studier.', settings:'Fristående skivstång, lätt böjda knän och neutral rygg omkring 45° lutning.', execution:'Dra stången mot naveln och kläm ihop skulderbladen.', feeling:'Tung kontraktion mitt mellan skulderbladen.', primary:'Mellersta ryggen, rhomboideus och trapezius.', secondary:'Bakre axlar, ländrygg, biceps.', setsReps:'3–4 set × 6–10 reps', restSeconds:105 },
        { id:'bank-seated-row', category:'Rygg – Helrygg', name:'Sittande kabelrodd', english:'Seated Cable Row', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Flera tränings- och EMG-studier med god ländryggsavlastning.', settings:'Lågt kabelfäste, fötter mot plattan och lätt böjda knän.', execution:'Dra handtaget mot nedre magen, låt skulderbladen glida isär och kläm dem tillbaka.', feeling:'Stretch i mitten av ryggen och klämkänsla mellan skulderbladen.', primary:'Mellersta ryggen, lats och trapezius.', secondary:'Biceps, bakre axlar.', setsReps:'3–4 set × 8–12 reps', restSeconds:105 },
        { id:'bank-chest-supported-row', category:'Rygg – Helrygg', name:'Bröststödd rodd', english:'Chest-Supported Row', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Stark biomekanisk fördel som avlastar ländryggen.', settings:'Roddmaskin med bröststöd, eller hantlar på bänk i 30–45°. Håll bröstet mot dynan och nacken i linje med ryggen.', execution:'Låt skulderbladen glida isär i botten. Dra armbågarna bakåt, cirka 45–60° från kroppen, och kläm ihop skulderbladen kontrollerat i toppen. Sänk på 2 sekunder.', feeling:'Stretch mellan skulderbladen i botten och tung kontraktion i övre/mellersta ryggen i toppen.', mistake:'Bröstet lyfter från dynan.', primary:'Övre och mellersta ryggen.', secondary:'Bakre axlar, biceps, underarmar.', setsReps:'3–4 set × 8–12 reps', restSeconds:105 },
        { id:'bank-face-pulls', category:'Rygg – Helrygg', name:'Facepulls', english:'Cable Face Pulls', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Vanlig i rehab med EMG-stöd, saknar större hypertrofistudier.', settings:'Kabelfäste i ansiktshöjd eller strax över, rephandtag.', execution:'Dra mot pannan samtidigt som du drar isär händerna och roterar ut axlarna.', feeling:'Känsla på baksida axel och högt mellan skulderbladen.', primary:'Bakre axlar och rotatorkuff.', secondary:'Övre rygg, biceps.', setsReps:'3 set × 15–20 reps', restSeconds:75 },
        { id:'bank-military-press', category:'Axlar', name:'Militärpress', english:'Overhead Barbell Press', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Välstuderad för styrka och främre axel, mindre isolerad data för utsida axel.', settings:'Stående skivstång i brösthöjd. Grepp strax utanför axelbredd.', execution:'Spänn mage och rumpa, pressa upp förbi ansiktet och sänk till nyckelbenen.', feeling:'Tung belastning i framsida axel och bålstabilitet.', primary:'Främre och mellersta axel.', secondary:'Triceps, övre bröst, bål.', setsReps:'3–4 set × 5–8 reps', restSeconds:150 },
        { id:'bank-lateral-raise', category:'Axlar', name:'Sidolyft', english:'Lateral Raise', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Ny studie visar likvärdig tillväxt mellan kabel och hantel.', settings:'Kabel: lägsta fästet, stå med sidan mot maskinen och håll handtaget i den bortre handen. Hantlar: stå eller sitt upprätt med hantlarna längs sidorna.', execution:'Sänk axlarna från öronen och lyft armen utåt, 15–30° framför kroppen. Led med armbågen, stanna i axelhöjd och sänk på 2–3 sekunder.', feeling:'Lokal bränna på utsidan av axeln.', mistake:'Axlarna dras upp eller kroppen gungar.', primary:'Mellersta axeln.', secondary:'Främre axel, supraspinatus, övre trapezius.', setsReps:'3–4 set × 12–15 reps', restSeconds:75 },
        { id:'bank-reverse-pec-dec', category:'Axlar', name:'Omvänd Pec-Dec', english:'Reverse Pec-Dec Fly', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Stöds främst av EMG och anatomi, saknar stora långtidsstudier. Neutralt grepp gav högre aktivitet i bakre axel än överhandsgrepp i en EMG-studie.', settings:'Bröstet mot dynan och handtag i axelhöjd. Välj neutralt grepp (handflatorna mot varandra) om maskinen har det.', execution:'För händerna utåt i en vid båge med nästan raka armar. Stanna innan skulderbladen kläms ihop. Släpp tillbaka på 2–3 sekunder.', feeling:'Isolerad kontakt på baksidan av axeln.', mistake:'För tung vikt, så att rörelsen blir en rodd.', primary:'Bakre axeln.', secondary:'Infraspinatus, rhomboideus, mellersta trapezius.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-squat', category:'Framsida lår', name:'Knäböj', english:'Barbell Back Squat', evidence:'★★★★★', evidenceScore:5, evidenceText:'Mest välstuderade benövningen med stort underlag för quads, gluteus och adduktorer.', settings:'Stång på övre rygg/axlar, fötter axelbrett eller något bredare.', execution:'Andas och spänn bålen, sätt dig ned i höft och knän och pressa upp genom foten.', feeling:'Belastning i framsida/insida lår och rumpa.', primary:'Quadriceps, gluteus maximus och adduktorer.', secondary:'Ländrygg, bål.', setsReps:'3–4 set × 5–10 reps', restSeconds:150 },
        { id:'bank-leg-press', category:'Framsida lår', name:'Benpress', english:'Leg Press', evidence:'★★★★☆', evidenceScore:4, evidenceText:'Flera jämförelser visar likvärdig quad-tillväxt som knäböj.', settings:'Ryggen helt i dynan, fötter lågt och axelbrett på plattan.', execution:'Sänk djupt utan att ländryggen lyfter och pressa upp kontrollerat.', feeling:'Pump och trötthet i framsida lår.', primary:'Framsida lår.', secondary:'Rumpa, insida lår.', setsReps:'3–4 set × 10–15 reps', restSeconds:105 },
        { id:'bank-leg-extension', category:'Framsida lår', name:'Benspark', english:'Leg Extension', evidence:'★★★★☆', evidenceScore:4, evidenceText:'RCT-stöd visar överlägsen tillväxt i rectus femoris jämfört med knäböj.', settings:'Knäleden i linje med maskinens rotationsaxel, kudde ovanför vristen.', execution:'Sträck benen helt, håll kort i toppen och sänk kontrollerat.', feeling:'Skarp isolerad spänning över framsidan av låret.', primary:'Framsida lår, särskilt rectus femoris.', secondary:'Inga stora sekundära muskler.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-seated-leg-curl', category:'Baksida ben & Rumpa', name:'Sittande lårcurl', english:'Seated Leg Curl', evidence:'★★★★☆', evidenceScore:4, evidenceText:'MRI-studie visar bättre hamstrings-tillväxt än liggande lårcurl.', settings:'Knäleden i linje med maskinens axel, lårkudden hårt mot låren.', execution:'Böj benen bakåt under sitsen, håll 1 sekund och släpp kontrollerat.', feeling:'Stretch i bottenläget och djup sammandragning bak i låret.', primary:'Samtliga delar av hamstrings.', secondary:'Vader.', setsReps:'3 set × 10–15 reps', restSeconds:75 },
        { id:'bank-prone-leg-curl', category:'Baksida ben & Rumpa', name:'Liggande lårcurl', english:'Lying / Prone Leg Curl', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Fungerar bra men slogs av sittande lårcurl i direkt MRI-jämförelse.', settings:'Ligg på mage, knäleden i linje med maskinens axel.', execution:'Pressa höften mot dynan, böj benen upp mot rumpan och sänk långsamt.', feeling:'Skarp kontraktion och pump i baksida lår.', primary:'Baksida lår.', secondary:'Vader.', setsReps:'3 set × 10–15 reps', restSeconds:75 },
        { id:'bank-rdl', category:'Baksida ben & Rumpa', name:'Rumänska marklyft', english:'Romanian Deadlift', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Stark biomekanik och god EMG-data, färre direkta MRI-dueller.', settings:'Stående med skivstång eller hantlar framför låren.', execution:'Skjut höften bakåt med lätt böjda knän, följ benen och pressa höften framåt.', feeling:'Stretch i baksida lår i botten och spänning i rumpan uppåt.', primary:'Hamstrings och gluteus maximus.', secondary:'Ländrygg, grepp, övre rygg.', setsReps:'3–4 set × 8–12 reps', restSeconds:105 },
        { id:'bank-hip-thrust', category:'Baksida ben & Rumpa', name:'Hip Thrust', english:'Barbell Hip Thrust', evidence:'★★★★☆', evidenceScore:4, evidenceText:'MRI-jämförelser visar lika stark gluteustillväxt som knäböj.', settings:'Skulderbladen mot en plan bänk, vadderad stång över höftvecket.', execution:'Haka lätt indragen, pressa upp höften genom hälarna och kläm ihop rumpan.', feeling:'Maximal spänning i sätet i toppläget.', primary:'Gluteus maximus.', secondary:'Framsida lår.', setsReps:'3–4 set × 8–12 reps', restSeconds:105 },
        { id:'bank-standing-calf', category:'Vader', name:'Stående vadpress', english:'Standing Calf Raise', evidence:'★★★★☆', evidenceScore:4, evidenceText:'MRI-stöd visar bättre tillväxt i gastrocnemius än sittande vadpress.', settings:'Framfoten på kanten och raka knän.', execution:'Sänk hälarna till stretch, pausa och pressa upp högt på tå.', feeling:'Djup stretch i botten och kraftig sammandragning i toppen.', primary:'Gastrocnemius och soleus.', secondary:'Fotstabilisatorer.', setsReps:'3–4 set × 10–15 reps', restSeconds:75 },
        { id:'bank-seated-calf', category:'Vader', name:'Sittande vadpress', english:'Seated Calf Raise', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Ger begränsad gastrocnemius-tillväxt jämfört med stående vadpress.', settings:'Sittande med knäna i cirka 90° och kuddar över låren.', execution:'Sänk hälarna djupt och pressa upp på framfoten.', feeling:'Arbete djupare i underbenet, särskilt soleus.', primary:'Soleus.', secondary:'Minimal gastrocnemius-effekt.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-barbell-curl', category:'Biceps', name:'Skivstångscurl', english:'Barbell Bicep Curl', evidence:'★★★★☆', evidenceScore:4, evidenceText:'Standardövning i många hypertrofistudier med starkt samlat underlag.', settings:'Axelbrett underhandsgrepp, stång eller EZ-stång.', execution:'Håll armbågarna stilla intill sidorna och curla upp utan att gunga.', feeling:'Jämn pump över framsidan av överarmen.', primary:'Biceps brachii.', secondary:'Brachialis, underarmar.', setsReps:'3 set × 8–12 reps', restSeconds:75 },
        { id:'bank-incline-curl', category:'Biceps', name:'Lutande hantelcurl', english:'Incline Dumbbell Curl', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Stöds av stretch-teori och mindre studier, resultaten jämfört med preacher curl är blandade.', settings:'Bänk i 45–60°, armarna hänger bakom kroppen.', execution:'Håll överarmarna nedåtpunkterande och curla upp kontrollerat till full extension.', feeling:'Djup stretch i biceps långa huvud i bottenläget.', primary:'Biceps, särskilt långa huvudet.', secondary:'Underarmar.', setsReps:'3 set × 10–12 reps', restSeconds:75 },
        { id:'bank-hammer-curl', category:'Biceps', name:'Hammercurl', english:'Dumbbell Hammer Curl', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'God anatomisk och EMG-logik, saknar stora långtidsjämförelser.', settings:'Neutralt grepp med tummarna uppåt eller framåt.', execution:'Håll armbågarna intill kroppen och lyft hantlarna mot axlarna.', feeling:'Spänning på utsidan av överarmen och övre underarmen.', primary:'Brachialis och brachioradialis.', secondary:'Biceps och greppmuskulatur.', setsReps:'3 set × 10–12 reps', restSeconds:75 },
        { id:'bank-overhead-triceps', category:'Triceps', name:'Overhead Triceps Extension i kabel', english:'Cable Overhead Extension', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'MRI-studie visar större tillväxt i långa huvudet än pushdown.', settings:'Ryggen mot maskinen, armbågar högt bredvid huvudet.', execution:'Sträck armarna helt och gå djupt bakom huvudet med kontrollerad rörelse.', feeling:'Djup stretch på baksidan av överarmen.', primary:'Triceps, särskilt långa huvudet.', secondary:'Bål som stabilisering.', setsReps:'3 set × 10–15 reps', restSeconds:75 },
        { id:'bank-triceps-pushdown', category:'Triceps', name:'Triceps Pushdown i kabel', english:'Cable Triceps Pushdown', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Väl använd i interventionsstudier för laterala och mediala huvuden.', settings:'Högsta kabelfästet, armbågarna låsta vid sidorna.', execution:'Pressa ned till raka armar och släpp kontrollerat upp till cirka 90°.', feeling:'Skarp kontraktion över baksidan av överarmen.', primary:'Triceps laterala och mediala huvuden.', secondary:'Bål.', setsReps:'3 set × 10–15 reps', restSeconds:75 },
        { id:'bank-dips', category:'Triceps', name:'Dips', english:'Parallel Bar Dips', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Beprövad i praktiken men få kontrollerade hypertrofijämförelser.', settings:'Smalt grepp i dipsställning, upprätt överkropp.', execution:'Sänk till cirka 90° i armbågen och pressa upp till raka armar.', feeling:'Tungt tryck i baksida överarm.', primary:'Triceps.', secondary:'Nedre bröst, främre axlar.', setsReps:'3 set × 8–12 reps', restSeconds:105 },
        { id:'bank-kabelcrunch', category:'Mage & Bål', name:'Kabelcrunches', english:'Kneeling Cable Crunch', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Följer principen om progressiv överbelastning men saknar direkta långtidsstudier.', settings:'Knästående, högsta kabelfäste och rep vid tinningarna.', execution:'Lås höften stilla och rulla bröstkorgen mot bäckenet.', feeling:'Sammandragning i raka magmusklerna, inte höftböjarna.', primary:'Rectus abdominis.', secondary:'Sneda magmuskler.', setsReps:'3 set × 12–15 reps', restSeconds:60 },
        { id:'bank-hanging-leg-raise', category:'Mage & Bål', name:'Hängande benlyft', english:'Hanging Leg Raise', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'EMG-stöd för mage och höftböjare, begränsad hypertrofidata.', settings:'Häng i räcke eller armbågsremmar utan sving.', execution:'Lyft benen och rulla bäckenet tydligt uppåt i toppen.', feeling:'Intensiv ansträngning i nedre magen.', primary:'Rectus abdominis, särskilt nedre delen.', secondary:'Höftböjare och grepp.', setsReps:'3 set × 10–15 reps', restSeconds:60 },
        { id:'bank-deadlift', category:'Helkropp', name:'Marklyft', english:'Conventional Deadlift', evidence:'★★★★☆', evidenceScore:4, evidenceText:'Mycket stark evidens för styrka och hela bakre kedjan.', settings:'Stång på golvet, fötter höftbrett och grepp strax utanför benen.', execution:'Spänn latsen, ta ut glappet i stången och pressa golvet bort, skjut sedan fram höften.', feeling:'Maximal spänning i bakre kedjan och grepp.', primary:'Hamstrings, gluteus, ländrygg och övre rygg.', secondary:'Quads, bål och underarmar.', setsReps:'3–4 set × 3–6 reps', restSeconds:180 },
        { id:'bank-sled-push', category:'Helkropp', name:'Släde (skjuta)', english:'Sled Push', timed:true, evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Bra för benstyrka och kondition med låg muskelömhet, eftersom momentet saknar excentrisk fas.', settings:'Ladda släden med en vikt som går att köra hela tiden. Greppa högt eller lågt på stolparna.', execution:'Luta kroppen framåt med raka armar, tryck med benen och ta korta, kraftfulla steg hela tiden.', feeling:'Tung ansträngning i lår och rumpa och hög puls.', mistake:'Ryggen svankar eller stegen blir för långa.', primary:'Framsida lår, rumpa och vader.', secondary:'Bål, axlar och armar.', setsReps:'3 set × 60 sek', restSeconds:90 },
        { id:'bank-supine-chin-tuck', category:'Bröstrygg & Bakre axel', name:'Liggande nackindragning med minilyft', english:'Supine Chin Tuck with Micro-lift', evidence:'★★★★★', evidenceScore:5, evidenceText:'Stark evidens från systematiska översikter: kontrollerad nackindragning (craniocervical flexion) förbättrar koordinationen i de djupa nackböjarna, korrigerar framåtskjutet huvud och minskar nacksmärta hos kontorsarbetare.', settings:'Ligg på rygg på en matta med böjda knän och fötterna i golvet. Lägg eventuellt en tunn hopvikt handduk under bakhuvudet för neutral nackposition. Blicken rakt upp mot taket.', execution:'Gör en mjuk nickning (lätt dubbelhaka) så att bakhuvudet glider uppåt längs mattan och lyft huvudet knappt 1–2 cm. Håll i 5 sekunder och sänk långsamt.', feeling:'Djup, lätt tröttande aktivering långt in framtill i halsen medan de ytliga halsmusklerna förblir mjuka.', mistake:'Hakan skjuts framåt och de ytliga halsmusklerna (sternocleidomastoideus) tar över lyftet.', primary:'Djupa nackböjare (Longus colli och Longus capitis).', secondary:'Nedre nackstabilisatorer, övre bröstryggens stabilisatorer.', setsReps:'2 set × 8 reps (5 s håll)', restSeconds:30, bodyweight:true },
        { id:'bank-prone-yw-raise', category:'Bröstrygg & Bakre axel', name:'Magliggande Y–W-lyft', english:'Prone Y–W Raises', evidence:'★★★★☆', evidenceScore:4, evidenceText:'Systematiska EMG-översikter visar att magliggande armlyft med utåtrotation ger mycket hög aktivering i nedre och mellersta trapezius med minimal överaktivitet i övre trapezius.', settings:'Ligg på mage på en matta med pannan mot en hoprullad handduk och hakan lätt indragen. Armarna utsträckta snett framåt i ett Y med tummarna mot taket.', execution:'Dra skulderbladen snett nedåt–bakåt och lyft armarna några centimeter i Y-form. Dra sedan armbågarna bakåt mot midjan till ett W, håll 2–3 sekunder och för tillbaka.', feeling:'Tydlig anspänning mitt emellan och strax nedanför skulderbladen, med öppen bröstkorg.', mistake:'Axlarna dras upp mot öronen eller ländryggen svankas för att lyfta armarna högre.', primary:'Nedre och mellersta trapezius.', secondary:'Rombmusklerna, bakre axeln (Deltoideus posterior), djupa ryggsträckare.', setsReps:'2 set × 8–10 reps (2–3 s håll)', restSeconds:30, bodyweight:true },
        { id:'bank-dead-bug', category:'Mage & Bål', name:'Dead bug med långsam utandning', english:'Dead Bug', evidence:'★★★★☆', evidenceScore:4, evidenceText:'Biomekanisk bålforskning visar att kontrollerad anti-extension i neutral ryggrad aktiverar djupa bålmuskler effektivt utan onödig skjuvbelastning på ländryggens diskar.', settings:'Ligg på rygg med armarna rakt upp mot taket och knän samt höfter böjda 90°. Pressa ländryggen stadigt ned i mattan.', execution:'Sänk långsamt motsatt arm och ben mot golvet samtidigt som du andas ut genom lätt sammanpressade läppar. Stanna innan svanken tappar kontakten med mattan och återgå kontrollerat.', feeling:'Djup, stabil korsettspänning runt hela magen och ländryggen som håller bäckenet stilla.', mistake:'Ländryggen svankar upp från golvet när arm och ben närmar sig bottenläget.', primary:'Djupa bukmuskeln (Transversus abdominis), raka bukmuskeln.', secondary:'Inre sneda magmuskeln, höftböjare (Iliopsoas).', setsReps:'2 set × 6–8 reps per sida', restSeconds:30, bodyweight:true },
        { id:'bank-side-plank', category:'Mage & Bål', name:'Sidoplanka', english:'Side Plank', timed:true, evidence:'★★★★★', evidenceScore:5, evidenceText:'Central övning i McGill Big 3. EMG-studier visar mycket hög aktivering i sneda magmuskler, quadratus lumborum och gluteus medius med låg kompressionsbelastning på ryggraden.', settings:'Ligg på sidan med armbågen rakt under axeln och kroppen i en rak linje. Fötterna staplade (eller knäna böjda 90° som lättare variant).', execution:'Pressa nedre armbågen i golvet, lyft höften och tryck den lätt framåt så att axlar, höft och ben bildar en rak linje. Håll nacken lång och pressa axeln bort från örat.', feeling:'Stark, jämn spänning längs undersidan av midjan och utsidan av den nedre höften.', mistake:'Höften faller bakåt eller sjunker mot golvet, eller nedre axeln glider upp mot örat.', primary:'Sneda magmusklerna, quadratus lumborum.', secondary:'Gluteus medius, axelstabilisatorer (Serratus anterior och rotatorkuff).', setsReps:'4 set × 20–25 sek (2 per sida)', restSeconds:30, bodyweight:true },
        { id:'bank-reverse-plank', category:'Baksida ben & Rumpa', name:'Omvänd planka', english:'Reverse Plank', timed:true, evidence:'★★★★☆', evidenceScore:4, evidenceText:'Studier (bl.a. 2022) visar att statiska set om 30 sekunder i omvänd planka ger en omedelbar minskning av framåtroterade axlar samtidigt som hela bakre muskelkedjan aktiveras isometriskt.', settings:'Sitt på golvet med raka ben och händerna strax bakom höften (fingrarna framåt eller lätt utåt). Dra axlarna bakåt och nedåt.', execution:'Pressa genom hälar och händer och lyft höften tills kroppen bildar en rak linje från axlar till fotleder. Hakan lätt indragen och blicken rakt upp för neutral nacke.', feeling:'Tydlig stretch över bröst och axlarnas framsida kombinerat med kraftfull anspänning i säte, baksida lår och ländrygg.', mistake:'Huvudet faller bakåt eller höften sjunker under setet.', primary:'Gluteus maximus, hamstrings, ryggsträckarna (Erector spinae).', secondary:'Bakre axeln, triceps, mellersta och nedre trapezius.', setsReps:'3 set × 20–30 sek', restSeconds:45, bodyweight:true },
        { id:'bank-sl-isometric-bridge', category:'Baksida ben & Rumpa', name:'Isometriskt enbens-höftlyft', english:'Single-Leg Isometric Glute Bridge', timed:true, evidence:'★★★★★', evidenceScore:5, evidenceText:'Bäckenlyft med cirka 90° knävinkel och lätt bakåttippat bäcken maximerar aktiveringen i gluteus maximus. Enbensvarianten ökar även kraven på gluteus medius och rotationsstabilitet.', settings:'Ligg på rygg med ena hälen i golvet (knävinkel cirka 90–100°, tårna lätt lyfta) och det andra knät draget in mot bröstet.', execution:'Tippa bäckenet lätt bakåt, pressa hälen i golvet och lyft höften tills lår och överkropp bildar en rak linje. Håll toppläget statiskt utan att höften vrider sig i sidled.', feeling:'Djup, isolerad trötthet och stark anspänning i sätet på ståbenet, utan nyp i ländryggen.', mistake:'Ländryggen översträcks i toppläget eller bäckenet tippar ned åt sidan på det lyfta benet.', primary:'Gluteus maximus, hamstrings.', secondary:'Gluteus medius, Transversus abdominis och Multifidi.', setsReps:'4 set × 20–30 sek (2 per ben)', restSeconds:30, bodyweight:true },
        { id:'bank-plank', category:'Mage & Bål', name:'Plankan', english:'Plank', timed:true, evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Vanlig bålövning med EMG-stöd, men begränsad hypertrofidata.', settings:'Underarmar i golvet med armbågarna under axlarna.', execution:'Spänn mage och rumpa och håll kroppen rak från axlar till hälar.', feeling:'Spänning i hela magen utan att ländryggen tar över.', mistake:'Höfterna sjunker eller åker upp.', primary:'Rectus abdominis och djupa bålmuskler.', secondary:'Axlar och rumpa.', setsReps:'3 set × 45 sek', restSeconds:45 },
        { id:'bank-kettlebell-swing', category:'Helkropp', name:'Kettlebell Swing', english:'Kettlebell Swing', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Välstuderad för explosivitet och höftstyrka, mindre ren hypertrofi än tung styrketräning.', settings:'Stående något bredare än axelbrett, kettlebell framför fötterna.', execution:'Fäll i höften, dra kulan bakåt och skjut höften framåt explosivt.', feeling:'Explosivt driv i rumpa och baksida lår.', primary:'Rumpa, hamstrings och bål.', secondary:'Ländrygg, axlar och grepp.', setsReps:'3–4 set × 15–20 reps', restSeconds:60 },
        { id:'bank-thrusters', category:'Helkropp', name:'Thrusters', english:'Barbell / Dumbbell Thrusters', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'God arbetskapacitet men begränsad styrke- och tillväxtstimulus om flåset begränsar.', settings:'Frontläge vid axlarna, stång eller hantlar.', execution:'Gör en frontböj och använd uppresningskraften för att pressa vikten över huvudet.', feeling:'Total utmattning i ben, axlar och kondition.', primary:'Framsida lår, rumpa, axlar och triceps.', secondary:'Bål och övre rygg.', setsReps:'3 set × 8–12 reps', restSeconds:90 },
        { id:'bank-chest-supported-rear-raise', category:'Axlar', name:'Bröststödda hantellyft', english:'Chest-Supported Dumbbell Rear Delt Raise', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Egen bedömning. Samma rörelse som Omvänd Pec-Dec, men ingen direkt jämförelse mellan varianterna hittades.', settings:'Ligg med bröstet mot en bänk i 30–45°. Låt hantlarna hänga rakt ned med handflatorna mot varandra.', execution:'Lyft armarna utåt och lätt bakåt, 45–60° från kroppen, med lätt böjda armbågar. Stanna när överarmarna är i höjd med ryggen och sänk på 2–3 sekunder.', feeling:'Bränna på baksidan av axeln, med lite arbete mellan skulderbladen.', mistake:'Skulderbladen kläms ihop före armlyftet.', primary:'Bakre axeln.', secondary:'Rhomboideus, mellersta trapezius, triceps långa huvud.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-kelso-shrug', category:'Rygg – Helrygg', name:'Kelso shrugs', english:'Scapular Retraction / Kelso Shrug', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Romboid- och trapeziusaktivitet stöds av biomekanik och EMG, men saknar stora direktjämförande hypertrofistudier.', settings:'Bröstet mot dynan eller en lutande bänk, raka armar och skulderbladen isär. Maskin, stång eller hantlar fungerar.', execution:'Håll armarna raka och dra skulderbladen bakåt och lätt nedåt, inte mot öronen. Pausa en sekund i toppen och låt skulderbladen glida isär långsamt.', feeling:'Högt mellan skulderbladen, utan att axlarna höjs.', mistake:'Armbågarna böjs, så att det blir en rodd.', primary:'Rhomboideus, mellersta trapezius.', secondary:'Bakre axel, övre trapezius.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-finger-roll-curl', category:'Biceps', name:'Bicepscurl med fingerrullning', english:'Barbell Curl with Finger Roll', evidence:'★★★★☆', evidenceScore:4, evidenceText:'Betyget gäller skivstångscurl. Fingerrullningen saknar eget underlag.', settings:'Stå med axelbrett underhandsgrepp, armbågarna intill sidorna och raka armar. En rak stång rullar lättast.', execution:'Låt stången rulla kontrollerat mot fingertopparna i botten. Slut handen, böj lätt i handleden och curla utan sving. Sänk på 2–3 sekunder.', feeling:'Arbete i underarmens insida i botten och pump i biceps på vägen upp.', mistake:'Samma vikt som i vanlig curl. Börja cirka 20–30 % lättare.', primary:'Biceps, fingerböjare.', secondary:'Brachialis, brachioradialis, handledsböjare.', setsReps:'3 set × 10–12 reps', restSeconds:75 },
        { id:'bank-wide-elbow-incline-row', category:'Bröstrygg & Bakre axel', name:'Bröststödd hantelrodd med breda armbågar', english:'45-Degree Incline Dumbbell Row, Elbows Wide', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Egen bedömning. 45-graders lutande rodd låg i topp för bakre axel i ett test av tio axelövningar från ACE (EMG).', settings:'Ligg med bröstet mot en bänk i cirka 45°, fötterna stadigt i golvet. Hantlarna hänger rakt ned och handflatorna pekar bakåt.', execution:'Dra armbågarna utåt och uppåt, cirka 60–80° från kroppen. Stanna när överarmarna är i höjd med ryggen, pausa en sekund och sänk på 2–3 sekunder.', feeling:'Arbete på baksidan av axeln och brett mellan skulderbladen, inte i latsen.', mistake:'Armbågarna glider in mot sidorna, så att latsen tar över.', primary:'Bakre axel, mellersta trapezius, rhomboideus.', secondary:'Mellersta axel, biceps, underarmar.', setsReps:'3–4 set × 8–12 reps', restSeconds:105 },
        { id:'bank-seated-rear-raise', category:'Bröstrygg & Bakre axel', name:'Sittande bakre axellyft', english:'Seated Bent-Over Rear Lateral Raise', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Egen bedömning. Låg i topp för bakre axel i ett test av tio axelövningar från ACE (EMG).', settings:'Sitt ytterst på bänken, fäll överkroppen framåt från höften med rak rygg och låt hantlarna hänga bakom vaderna.', execution:'Lyft armarna utåt i en vid båge med lätt böjda armbågar till axelhöjd. Sänk långsamt.', feeling:'Lokal bränna på baksidan av axeln.', mistake:'Överkroppen gungar upp för att hjälpa till.', primary:'Bakre axeln.', secondary:'Mellersta axel, mellersta trapezius, rhomboideus, infraspinatus.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-prone-t-raise', category:'Bröstrygg & Bakre axel', name:'Liggande T-lyft', english:'Prone T Raise / Prone Horizontal Abduction', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Egen bedömning. EMG-studier visar hög aktivitet i bakre axel och mellersta trapezius. Långtidsstudier saknas.', settings:'Ligg på mage på plan eller lätt lutad bänk (0–30°). Armarna hänger rakt ned och tummarna pekar framåt. Börja med 1–3 kg.', execution:'Vrid tummarna mot taket och lyft armarna rakt ut åt sidorna, cirka 90–100° från kroppen. Pausa 1–2 sekunder i toppen och sänk kontrollerat.', feeling:'Arbete mitt mellan skulderbladen och på baksidan av axeln.', mistake:'För tung vikt, så att axlarna dras mot öronen.', primary:'Mellersta trapezius, bakre axel.', secondary:'Rhomboideus, nedre trapezius, rotatorkuff.', setsReps:'3 set × 12–15 reps', restSeconds:75 },
        { id:'bank-prone-y-raise', category:'Bröstrygg & Bakre axel', name:'Liggande Y-lyft', english:'Prone Y Raise', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Egen bedömning. Gav högst aktivitet i nedre trapezius av tio testade övningar (EMG). Långtidsstudier saknas.', settings:'Ligg med bröstet mot en bänk i 30–45°. Armarna hänger ned och tummarna pekar framåt. Börja utan vikt eller med 1–2 kg.', execution:'Lyft armarna snett framåt och uppåt till ett Y, cirka 125–135° från kroppen, med tummarna mot taket. Håll nacken avslappnad. Pausa en sekund och sänk långsamt.', feeling:'Arbete lågt och inåt mot ryggraden, under skulderbladen.', mistake:'Ländryggen svankar för att lyfta högre.', primary:'Nedre trapezius.', secondary:'Mellersta trapezius, bakre axel, rotatorkuff.', setsReps:'3 set × 10–15 reps', restSeconds:75 },
        { id:'bank-prone-external-rotation', category:'Bröstrygg & Bakre axel', name:'Liggande utåtrotation i 90°', english:'Prone External Rotation at 90°', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Egen bedömning. Ger hög aktivitet i nedre trapezius i förhållande till övre trapezius (EMG).', settings:'Ligg på mage på plan bänk. Låt överarmen vila på bänken rakt ut från axeln, med armbågen utanför kanten och underarmen hängande. Börja med 1–3 kg.', execution:'Håll 90° i armbågen, rotera underarmen framåt och uppåt tills den är nära vågrät och sänk på 2–3 sekunder. Träna en arm i taget.', feeling:'Djupt på baksidan av axeln och under skulderbladet.', mistake:'Överarmen lyfts från bänken eller rörelsen blir ryckig.', primary:'Infraspinatus, teres minor.', secondary:'Nedre trapezius, bakre axel.', setsReps:'2–3 set × 12–15 reps per sida', restSeconds:60 },
        { id:'bank-side-external-rotation', category:'Bröstrygg & Bakre axel', name:'Sidliggande utåtrotation', english:'Side-Lying External Rotation', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Egen bedömning. Gav högst aktivitet i bakre axel, mellersta trapezius och rhomboideus bland fem utåtrotationer (EMG).', settings:'Ligg på sidan på bänken med en hoprullad handduk mellan armbågen och sidan. Böj armbågen 90° och håll hanteln framför magen.', execution:'Håll armbågen mot handduken och rotera hanteln uppåt så långt axeln tillåter utan att bålen vrids. Sänk på 3 sekunder.', feeling:'Arbete på baksidan av axeln och på skulderbladets utsida.', mistake:'Kroppen rullar bakåt.', primary:'Infraspinatus, teres minor.', secondary:'Bakre axel, mellersta trapezius, rhomboideus.', setsReps:'2–3 set × 12–15 reps per sida', restSeconds:60 },
        { id:'bank-one-arm-row', category:'Bröstrygg & Bakre axel', name:'Enarms hantelrodd med bänkstöd', english:'One-Arm Dumbbell Row', evidence:'★★★☆☆', evidenceScore:3, evidenceText:'Egen bedömning. En studie mätte cirka 79 % av maximal aktivitet i mellersta trapezius (EMG).', settings:'Stöd ena handen och knät på bänken, håll ryggen neutral och låt hanteln hänga under axeln.', execution:'Låt skulderbladet glida framåt i botten. Dra armbågen mot höften för mer lats, eller snett utåt för mer övre rygg. Pausa kort och sänk kontrollerat.', feeling:'Stretch runt skulderbladet i botten och kraftig kontraktion i ryggen i toppen.', mistake:'Bålen vrids upp för att få med vikten.', primary:'Lats, mellersta trapezius, rhomboideus.', secondary:'Bakre axel, biceps, grepp, bål.', setsReps:'3–4 set × 8–12 reps per sida', restSeconds:90 },
        { id:'bank-thoracic-extension', category:'Bröstrygg & Bakre axel', name:'Bröstryggslyft över bänkkant', english:'Prone Thoracic Extension on Bench', evidence:'★★☆☆☆', evidenceScore:2, evidenceText:'Egen bedömning. Metaanalyser tyder på att träningsprogram kan minska uttalad kutryggighet, men den här varianten är inte testad separat.', settings:'Ligg på mage på plan bänk med bänkkanten mitt på bröstbenet och tårna i golvet. Kontrollera att bänken står stadigt. Händerna vid tinningarna eller en lätt hantel mot övre bröstet.', execution:'Runda övre ryggen lätt över kanten och lyft sedan bröstkorgen genom att sträcka bröstryggen. Håll nedre revbenen mot bänken, pausa 2–3 sekunder och sänk långsamt.', feeling:'Arbete längs ryggraden i höjd med skulderbladen, inte i ländryggen.', mistake:'Rörelsen kommer från ländryggen eller nacken.', primary:'Ryggsträckarna i bröstryggen.', secondary:'Mellersta och nedre trapezius.', setsReps:'3 set × 10–12 reps', restSeconds:60, bodyweight:true }
      ];

      /**
       * Förifylld träningsrutin i exakt ordning (1–7 kärnövningar, 8–9 valfria)
       */
      const BUILTIN_ROUTINE = [
        {
          id: 'pullups',
          order: 1,
          name: 'Pullups',
          focus: 'Rygg / Lats',
          priority: false,
          badgeStyle: 'badge-focus',
          goal: '3 × max (el. 6–10)',
          defaultSets: 3,
          defaultReps: '8',
          restSeconds: 120,
          optional: false,
          bankId: 'bank-pullups',
          bodyweight: true,
          tips: 'Dra ner armbågarna mot höfterna och håll nere skulderbladen i starten. Använd kroppsvikt (0 kg) eller lägg till extra vikt vid behov.'
        },
        {
          id: 'omvanda-flyes-maskin',
          order: 2,
          name: 'Omvända flyes i maskin',
          focus: 'Bakre deltoideus (Prioritet)',
          priority: true,
          badgeStyle: 'badge-priority',
          goal: '4 × 12–15',
          defaultSets: 4,
          defaultReps: '14',
          restSeconds: 75,
          optional: false,
          bankId: 'bank-reverse-pec-dec',
          tips: 'Skjut händerna långt utåt åt sidorna i en vid båge. Stanna precis innan skulderbladen kläms ihop så att trapezius kopplas bort.'
        },
        {
          id: 'sidolyft-kabel',
          order: 3,
          name: 'Sidolyft i kabelmaskin (el. sittande hantlar)',
          focus: 'Mellersta deltoideus',
          priority: false,
          badgeStyle: 'badge-focus',
          goal: '3–4 × 12–15',
          defaultSets: 4,
          defaultReps: '14',
          restSeconds: 75,
          optional: false,
          bankId: 'bank-lateral-raise',
          tips: 'Sänk axlarna bort från öronen, lyft utåt mot väggarna (ca 20–30° framåt) och stanna i axelhöjd.'
        },
        {
          id: 'chest-supported-row',
          order: 4,
          name: 'Chest-supported row (maskin el. lutande bänk)',
          focus: 'Övre rygg / Skulderblad',
          priority: false,
          badgeStyle: 'badge-focus',
          goal: '3 × 10–12',
          defaultSets: 3,
          defaultReps: '11',
          restSeconds: 105,
          optional: false,
          bankId: 'bank-chest-supported-row',
          tips: 'Låt skulderbladen glida isär i bottenläget och kläm ihop dem kontrollerat i toppen. Sitt kvar på samma station inför Kelso shrugs.'
        },
        {
          id: 'kelso-shrugs',
          order: 5,
          name: 'Kelso shrugs (samma station direkt efter)',
          focus: 'Skulderblad (romboider / mellersta traps)',
          priority: false,
          badgeStyle: 'badge-focus',
          goal: '3 × 12–15',
          defaultSets: 3,
          defaultReps: '14',
          restSeconds: 75,
          optional: false,
          bankId: 'bank-kelso-shrug',
          tips: 'Håll armarna raka och dra skulderbladen rakt bakåt och lätt nedåt – aldrig upp mot öronen. Pausa en sekund i toppläget.'
        },
        {
          id: 'latsdrag-smalt',
          order: 6,
          name: 'Latsdrag (medelbrett överhandsgrepp)',
          focus: 'Rygg / Lats',
          priority: false,
          badgeStyle: 'badge-focus',
          goal: '3 × 10–12',
          defaultSets: 3,
          defaultReps: '11',
          restSeconds: 105,
          optional: false,
          bankId: 'bank-lat-pulldown',
          tips: 'Dra stången kontrollerat mot övre bröstet och håll axlarna borta från öronen. Smalt neutralt grepp är ett bra alternativ om det känns bättre för axlarna.'
        },
        {
          id: 'bicepscurl-fingerrullning',
          order: 7,
          name: 'Bicepscurl med fingerrullning (stång)',
          focus: 'Biceps & grepp',
          priority: false,
          badgeStyle: 'badge-amber',
          goal: '3 × 10–12',
          defaultSets: 3,
          defaultReps: '11',
          restSeconds: 75,
          optional: false,
          bankId: 'bank-finger-roll-curl',
          tips: 'Låt stången rulla kontrollerat ut mot fingertopparna i botten, slut handen först och curla sedan upp utan sving.'
        },
        {
          id: 'broststodda-hantellyft',
          order: 8,
          name: 'Bröststödda hantellyft',
          focus: 'Extra bakre deltoideus',
          priority: false,
          badgeStyle: 'badge-priority',
          goal: '3 × 12–15',
          defaultSets: 3,
          defaultReps: '14',
          restSeconds: 75,
          optional: true,
          bankId: 'bank-chest-supported-rear-raise',
          tips: 'Ligg mot en 30–45° lutande bänk och lyft armarna ca 45–60° ut från kroppen med kontrollerat tempo.'
        },
        {
          id: 'bankpress',
          order: 9,
          name: 'Bänkpress',
          focus: 'Bröst / Styrka',
          priority: false,
          badgeStyle: 'badge-amber',
          goal: '3–4 × 4–6',
          defaultSets: 3,
          defaultReps: '5',
          restSeconds: 150,
          optional: true,
          bankId: 'bank-bench-press',
          tips: 'Pressa skulderbladen stabilt mot bänken. Du kan göra övningen var du vill i passet.'
        }
      ];

      const PASS_B_EXERCISES = [
        { id:'passb-latsdrag', order:1, name:'Latsdrag i kabel (medelbrett överhandsgrepp)', focus:'Rygg / Lats', priority:false, badgeStyle:'badge-focus', goal:'3 × 6–10', defaultSets:3, defaultReps:'8', restSeconds:120, optional:false, bankId:'bank-lat-pulldown', tips:'Dra stången mot övre bröstet och håll axlarna borta från öronen. Saknas sits med lårstöd: sitt på bänken eller stå på knä under kabeln.' },
        { id:'passb-rodd-hantlar', order:4, name:'Bröststödd rodd med hantlar (lutande bänk)', focus:'Övre rygg / Skulderblad', priority:false, badgeStyle:'badge-focus', goal:'3 × 10–12', defaultSets:3, defaultReps:'11', restSeconds:105, optional:false, bankId:'bank-chest-supported-row', tips:'Bänk i 30–45°. Låt skulderbladen glida isär i botten och kläm ihop dem kontrollerat i toppen. Ligg kvar inför Kelso shrugs.' },
        { id:'passb-kelso-hantlar', order:5, name:'Kelso shrugs med hantlar (samma bänk direkt efter)', focus:'Skulderblad (romboider / mellersta traps)', priority:false, badgeStyle:'badge-focus', goal:'3 × 12–15', defaultSets:3, defaultReps:'14', restSeconds:75, optional:false, bankId:'bank-kelso-shrug', tips:'Håll armarna raka och dra skulderbladen bakåt och lätt nedåt, aldrig mot öronen. Pausa en sekund i toppen.' },
        { id:'passb-raka-latsdrag', order:6, name:'Raka latsdrag i kabel', focus:'Rygg / Lats', priority:false, badgeStyle:'badge-focus', goal:'3 × 12–15', defaultSets:3, defaultReps:'14', restSeconds:75, optional:false, bankId:'bank-straight-arm-pulldown', tips:'Håll lätt böj i armarna och tryck stången mot låren utan att böja mer i armbågen.' }
      ];

      const PASS_B_ROUTINE_ID = 'routine_pass_b_kabel';

      const OFFICE_POSTURE_ROUTINE_ID = 'routine_office_posture';
      const OFFICE_POSTURE_EXERCISES = [
        { id:'office-chin-tuck', order:1, name:'Liggande nackindragning med minilyft', focus:'Djupa nackböjare', priority:false, badgeStyle:'badge-focus', goal:'2 × 8', defaultSets:2, defaultReps:'8', restSeconds:30, optional:false, bankId:'bank-supine-chin-tuck', bodyweight:true, tips:'Nicka mjukt, lyft bakhuvudet 1–2 cm och håll i 5 sekunder. Ytliga halsmuskler ska vara avslappnade.' },
        { id:'office-prone-yw', order:2, name:'Magliggande Y–W-lyft', focus:'Nedre & mellersta trapezius', priority:false, badgeStyle:'badge-focus', goal:'2 × 8–10', defaultSets:2, defaultReps:'9', restSeconds:30, optional:false, bankId:'bank-prone-yw-raise', bodyweight:true, tips:'Dra skulderbladen nedåt–bakåt, lyft i Y och dra till W. Håll 2–3 sekunder utan att dra upp axlarna.' },
        { id:'office-dead-bug', order:3, name:'Dead bug med långsam utandning', focus:'Djup bålstabilitet', priority:false, badgeStyle:'badge-focus', goal:'2 × 6–8 per sida', defaultSets:2, defaultReps:'7', restSeconds:30, optional:false, bankId:'bank-dead-bug', bodyweight:true, tips:'Sänk motsatt arm och ben under långsam utandning. Ländryggen ska hela tiden vara i kontakt med mattan.' },
        { id:'office-side-plank', order:4, name:'Sidoplanka', focus:'Sneda bukmuskler & quadratus lumborum', priority:false, badgeStyle:'badge-focus', goal:'4 × 20–25 s (2 per sida)', defaultSets:4, defaultReps:'22', restSeconds:30, optional:false, timed:true, bankId:'bank-side-plank', bodyweight:true, tips:'Gör 2 set per sida (växla sida varje set). Höften rakt upp, axeln bort från örat.' },
        { id:'office-reverse-plank', order:5, name:'Omvänd planka', focus:'Bakre kedjan & bröstöppning', priority:false, badgeStyle:'badge-focus', goal:'3 × 20–30 s', defaultSets:3, defaultReps:'25', restSeconds:45, optional:false, timed:true, bankId:'bank-reverse-plank', bodyweight:true, tips:'Pressa genom hälar och händer, rak linje axlar–fotleder, blicken rakt upp.' },
        { id:'office-sl-bridge', order:6, name:'Isometriskt enbens-höftlyft', focus:'Säte & bålstabilitet', priority:false, badgeStyle:'badge-focus', goal:'4 × 20–30 s (2 per ben)', defaultSets:4, defaultReps:'25', restSeconds:30, optional:false, timed:true, bankId:'bank-sl-isometric-bridge', bodyweight:true, tips:'Gör 2 set per ben (växla ben varje set). Tippa bäckenet bakåt och håll höften stilla i sidled.' }
      ];

      const PRESET_EXERCISES = PASS_B_EXERCISES.concat(OFFICE_POSTURE_EXERCISES);

      function createOfficePostureRoutine() {
        return {
          id: OFFICE_POSTURE_ROUTINE_ID,
          name: 'Office Posture (15 min, kroppsvikt)',
          exerciseIds: OFFICE_POSTURE_EXERCISES.map(function (item) { return item.id; }),
          overrides: {},
          draft: null,
          unknownFields: {}
        };
      }

      function createPassBRoutine() {
        return {
          id: PASS_B_ROUTINE_ID,
          name: 'Pass B: bänk, hantlar, kabel',
          exerciseIds: ['passb-latsdrag', 'broststodda-hantellyft', 'sidolyft-kabel', 'passb-rodd-hantlar', 'passb-kelso-hantlar', 'passb-raka-latsdrag', 'bicepscurl-fingerrullning', 'bankpress'],
          overrides: {
            'broststodda-hantellyft': { optional: false, priority: true, focus: 'Bakre deltoideus (Prioritet)', goal: '4 × 12–15', defaultSets: 4 }
          },
          draft: null,
          unknownFields: {}
        };
      }

      const PASS_B_ID_MAP = {
        custom_passb_latsdrag: 'passb-latsdrag',
        custom_passb_rodd_hantlar: 'passb-rodd-hantlar',
        custom_passb_kelso_hantlar: 'passb-kelso-hantlar',
        custom_passb_raka_latsdrag: 'passb-raka-latsdrag'
      };

      function remapPassBIds(state) {
        const next = JSON.parse(JSON.stringify(state));
        const has = function (obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); };
        const mapId = function (id) { return has(PASS_B_ID_MAP, id) ? PASS_B_ID_MAP[id] : id; };
        const mapKeys = function (obj) {
          const result = {};
          Object.keys(obj || {}).forEach(function (key) {
            const target = mapId(key);
            if (target !== key && has(obj, target)) return;
            result[target] = obj[key];
          });
          return result;
        };
        const mapDraft = function (draft) {
          if (draft && draft.exercises) draft.exercises = mapKeys(draft.exercises);
          return draft;
        };
        next.customExercises = next.customExercises.filter(function (item) { return !has(PASS_B_ID_MAP, item.id); });
        next.routines.forEach(function (routine) {
          routine.exerciseIds = routine.exerciseIds.map(mapId).filter(function (id, index, all) { return all.indexOf(id) === index; });
          routine.overrides = mapKeys(routine.overrides);
          mapDraft(routine.draft);
        });
        next.history.forEach(function (entry) {
          if (!entry || !Array.isArray(entry.exercises)) return;
          entry.exercises.forEach(function (exercise) { if (exercise) exercise.id = mapId(exercise.id); });
        });
        mapDraft(next.draft);
        return next;
      }

      const KEY_DRAFT = 'op12_axel_drag_draft_v1';
      const KEY_HISTORY = 'op12_axel_drag_history_v1';
      const KEY_CUSTOM_EXERCISES = 'op12_axel_drag_custom_exercises_v1';
      const KEY_ROUTINES = 'op12_axel_drag_routines_v1';
      const KEY_ACTIVE_ROUTINE = 'op12_axel_drag_active_routine_v1';
      const KEY_UNKNOWN_FIELDS = 'op12_axel_drag_backup_unknown_fields_v1';
      const KEY_VIEW_STATE = 'op12_axel_drag_view_state_v1';
      const KEY_DATA_VERSION = 'op12_axel_drag_data_version_v1';
      const KEY_REST_NOTIFICATION = 'op12_axel_drag_rest_notification_v1';
      const KEY_REST_TIP = 'op12_axel_drag_rest_tip_v1';
      const STORAGE_DB_NAME = 'op12-axel-drag-local';
      const STORAGE_STORE_NAME = 'app-data';
      const STORAGE_MIGRATION_KEY = '__legacy_localstorage_migrated__';
      const STORAGE_KEYS = [
        KEY_DRAFT,
        KEY_HISTORY,
        KEY_CUSTOM_EXERCISES,
        KEY_ROUTINES,
        KEY_ACTIVE_ROUTINE,
        KEY_UNKNOWN_FIELDS,
        KEY_VIEW_STATE,
        KEY_DATA_VERSION,
        KEY_REST_NOTIFICATION,
        KEY_REST_TIP
      ];
      const storageCache = new Map();
      let storageDatabase = null;
      let storageFallbackMessage = '';

      function openStorageDatabase() {
        return new Promise(function (resolve, reject) {
          const request = window.indexedDB.open(STORAGE_DB_NAME, 1);
          let settled = false;
          request.onupgradeneeded = function () {
            if (!request.result.objectStoreNames.contains(STORAGE_STORE_NAME)) {
              request.result.createObjectStore(STORAGE_STORE_NAME);
            }
          };
          request.onsuccess = function () {
            if (settled) {
              request.result.close();
              return;
            }
            settled = true;
            resolve(request.result);
          };
          request.onerror = function () {
            if (settled) return;
            settled = true;
            reject(request.error || new Error('IndexedDB could not be opened.'));
          };
          request.onblocked = function () {
            if (settled) return;
            settled = true;
            reject(new Error('IndexedDB upgrade is blocked by another app tab.'));
          };
        });
      }

      function readStorageDatabase(database) {
        return new Promise(function (resolve, reject) {
          const transaction = database.transaction(STORAGE_STORE_NAME, 'readonly');
          const request = transaction.objectStore(STORAGE_STORE_NAME).openCursor();
          request.onsuccess = function () {
            const cursor = request.result;
            if (!cursor) return;
            storageCache.set(String(cursor.key), String(cursor.value));
            cursor.continue();
          };
          request.onerror = function () {
            reject(request.error || transaction.error || new Error('IndexedDB read failed.'));
          };
          transaction.oncomplete = resolve;
          transaction.onabort = function () {
            reject(transaction.error || new Error('IndexedDB read was aborted.'));
          };
        });
      }

      function writeStorageBatch(database, batch) {
        return new Promise(function (resolve, reject) {
          const transaction = database.transaction(STORAGE_STORE_NAME, 'readwrite');
          const store = transaction.objectStore(STORAGE_STORE_NAME);
          batch.forEach(function (value, key) {
            if (value === null) store.delete(key);
            else store.put(value, key);
          });
          transaction.oncomplete = resolve;
          transaction.onabort = function () {
            reject(transaction.error || new Error('IndexedDB write was aborted.'));
          };
          transaction.onerror = function () {
            reject(transaction.error || new Error('IndexedDB write failed.'));
          };
          if (typeof transaction.commit === 'function') transaction.commit();
        });
      }

      function readLegacyLocalStorage(keys) {
        keys.forEach(function (key) {
          if (storageCache.has(key)) return;
          try {
            const value = window.localStorage.getItem(key);
            if (value !== null) storageCache.set(key, value);
          } catch (error) {
            console.error('Could not read legacy local workout data.', error);
          }
        });
      }

      // Nycklar som bara finns aktuella i localStorage (IndexedDB-skrivning misslyckades)
      const STORAGE_FALLBACK_KEYS_KEY = 'op12_storage_fallback_keys_v1';

      function readFallbackKeys() {
        try {
          const parsed = JSON.parse(window.localStorage.getItem(STORAGE_FALLBACK_KEYS_KEY) || '[]');
          return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch (error) {
          return [];
        }
      }

      function markFallbackKeys(keys) {
        try {
          const merged = Array.from(new Set(readFallbackKeys().concat(keys)));
          window.localStorage.setItem(STORAGE_FALLBACK_KEYS_KEY, JSON.stringify(merged));
        } catch (error) {
          console.error('Could not record local storage fallback keys.', error);
        }
      }

      // localStorage är nyare än IndexedDB för markerade nycklar: för över dem och rensa markeringen
      async function reconcileFallbackKeys(database) {
        const keys = readFallbackKeys();
        if (keys.length === 0) return;
        const batch = new Map();
        keys.forEach(function (key) {
          let value = null;
          try { value = window.localStorage.getItem(key); } catch (error) { value = null; }
          if (value === null) storageCache.delete(key);
          else storageCache.set(key, value);
          batch.set(key, value);
        });
        await writeStorageBatch(database, batch);
        try { window.localStorage.removeItem(STORAGE_FALLBACK_KEYS_KEY); } catch (error) { /* markeringen rensas vid nästa start */ }
      }

      function writeLegacyLocalStorageBatch(batch) {
        let failed = false;
        const writtenKeys = [];
        batch.forEach(function (value, key) {
          try {
            if (value === null) window.localStorage.removeItem(key);
            else window.localStorage.setItem(key, value);
            writtenKeys.push(key);
          } catch (error) {
            failed = true;
            console.error('Could not save workout data to local storage fallback.', error);
          }
        });
        if (writtenKeys.length > 0) markFallbackKeys(writtenKeys);
        return failed;
      }

      function reportStorageWriteFailure(error, batch) {
        console.error('Could not save workout data to IndexedDB; trying local storage fallback.', error);
        const fallbackFailed = writeLegacyLocalStorageBatch(batch);
        if (typeof showToast === 'function') {
          showToast(fallbackFailed
            ? 'Kunde inte spara lokala data. Kontrollera lagringsutrymmet.'
            : 'IndexedDB kunde inte spara; data sparades i webbläsarens reservlagring.');
        }
        return !fallbackFailed;
      }

      const storageWriteQueue = window.createStorageWriteQueue(function (batch) {
        if (!storageDatabase) {
          const failed = writeLegacyLocalStorageBatch(batch);
          if (failed) throw new Error('Local storage fallback write failed.');
          return Promise.resolve();
        }
        return writeStorageBatch(storageDatabase, batch);
      }, function (error, batch) {
        if (storageDatabase) {
          return reportStorageWriteFailure(error, batch);
        } else {
          console.error('Could not save workout data to local storage fallback.', error);
          const fallbackFailed = writeLegacyLocalStorageBatch(batch);
          if (typeof showToast === 'function') {
            showToast(fallbackFailed
              ? 'Kunde inte spara lokala data. Kontrollera lagringsutrymmet.'
              : 'Data sparades i webbläsarens reservlagring.');
          }
          return !fallbackFailed;
        }
      });

      async function initializeAppStorage(keys) {
        try {
          if (!window.indexedDB) throw new Error('IndexedDB is unavailable.');
          storageDatabase = await openStorageDatabase();
          storageDatabase.onversionchange = function () {
            storageDatabase.close();
            storageDatabase = null;
          };
          await readStorageDatabase(storageDatabase);
          if (!storageCache.has(STORAGE_MIGRATION_KEY)) {
            readLegacyLocalStorage(keys);
            storageCache.set(STORAGE_MIGRATION_KEY, '1');
            await writeStorageBatch(storageDatabase, new Map(storageCache));
          }
          await reconcileFallbackKeys(storageDatabase);
        } catch (error) {
          if (storageDatabase) storageDatabase.close();
          storageDatabase = null;
          storageFallbackMessage = 'IndexedDB är inte tillgängligt; webbläsarens lokala lagring används.';
          console.error('IndexedDB initialization failed; using local storage fallback.', error);
          readLegacyLocalStorage(keys);
        }

        return {
          getItem: function (key) {
            return storageCache.has(key) ? storageCache.get(key) : null;
          },
          setItem: function (key, value) {
            const serialized = String(value);
            storageCache.set(key, serialized);
            storageWriteQueue.enqueue(key, serialized);
          },
          removeItem: function (key) {
            storageCache.delete(key);
            storageWriteQueue.enqueue(key, null);
          },
          flush: function () { return storageWriteQueue.flush(); }
        };
      }

      const appStorage = await initializeAppStorage(STORAGE_KEYS);
      const customExercisesRepo = DataRepo.createCollectionRepo(appStorage, KEY_CUSTOM_EXERCISES, {
        sanitize: function (value) { return sanitizeCustomExercises(value); }
      });
      const routinesRepo = DataRepo.createCollectionRepo(appStorage, KEY_ROUTINES, {
        sanitize: function (value) { return sanitizeRoutines(value); },
        fallback: function () { return [createDefaultRoutine()]; }
      });
      const historyRepo = DataRepo.createCollectionRepo(appStorage, KEY_HISTORY);

      function loadViewState() {
        try {
          const raw = appStorage.getItem(KEY_VIEW_STATE);
          const parsed = raw ? JSON.parse(raw) : null;
          if (!parsed || typeof parsed !== 'object') return { tab: 'workout', scrollY: 0 };
          return {
            tab: ['history', 'analysis'].indexOf(parsed.tab) !== -1 ? parsed.tab : 'workout',
            scrollY: Number.isFinite(parsed.scrollY) ? Math.max(0, Math.round(parsed.scrollY)) : 0
          };
        } catch (error) {
          console.error('Kunde inte läsa sparat visningsläge.', error);
          return { tab: 'workout', scrollY: 0 };
        }
      }

      const initialViewState = loadViewState();
      let activeTabName = initialViewState.tab;
      let viewSaveTimerId = null;
      let sessionClockIntervalId = null;

      const GENERIC_CUSTOM_TIP = 'Egen övning – använd kontrollerad teknik som passar din träning.';

      function goalFromSetsReps(setsReps) {
        return String(setsReps || '').replace(/\s*set\b/, '').replace(/\s*reps\b/, '').replace(/\s*sek\b/, ' s').trim();
      }

      function defaultsFromSetsReps(setsReps) {
        const match = String(setsReps || '').match(/(\d+)(?:–\d+)?\s*set\s*×\s*(\d+)(?:–(\d+))?/);
        if (!match) return { sets: 3, reps: 10 };
        const low = Number(match[2]);
        const high = match[3] ? Number(match[3]) : low;
        return { sets: Number(match[1]), reps: Math.round((low + high) / 2) };
      }

      function resolveCustomTips(item, bankItem) {
        const saved = typeof item.tips === 'string' ? item.tips.trim().slice(0, 500) : '';
        if (saved && saved !== GENERIC_CUSTOM_TIP) return saved;
        return bankItem ? bankItem.execution : GENERIC_CUSTOM_TIP;
      }

      function resolveCustomGoal(item, bankItem, defaultSets, defaultReps, isTimed) {
        const saved = typeof item.goal === 'string' ? item.goal.trim().slice(0, 40) : '';
        if (saved.includes('–')) return saved;
        if (bankItem) return goalFromSetsReps(bankItem.setsReps);
        return saved || (defaultSets + ' × ' + defaultReps + (isTimed ? ' s' : ''));
      }

      let customExercises = loadCustomExercises();
      let routines = loadRoutines();
      let activeRoutineId = loadActiveRoutineId();
      let ROUTINE = getRoutineExerciseList();
      let historyList = loadHistory();
      let draftState = null;
      let expandedTips = {};
      let expandedHistory = {};
      let modalConfirmCallback = null;
      const modalOpeners = new Map();
      let pendingBackupImport = null;
      let backupImportTrigger = null;
      let toastTimerId = null;
      let routineEditMode = false;
      let importedUnknownFields = loadImportedUnknownFields();

      const preMigrationState = {
        customExercises: customExercises,
        routines: routines,
        activeRoutineId: activeRoutineId,
        historyList: historyList
      };
      try {
        const rawDraft = appStorage.getItem(KEY_DRAFT);
        let parsedDraft = null;
        try { parsedDraft = rawDraft ? JSON.parse(rawDraft) : null; } catch (draftError) { parsedDraft = null; }
        const dataVersion = Number(appStorage.getItem(KEY_DATA_VERSION) || 0);
        const state = remapPassBIds({
          customExercises: customExercises,
          routines: routines,
          activeRoutineId: activeRoutineId,
          history: historyList,
          draft: parsedDraft
        });
        if (routines.length < 100 && dataVersion < 1 && !routines.some(function (routine) { return routine.id === PASS_B_ROUTINE_ID; })) {
          state.routines.push(createPassBRoutine());
        }
        if (routines.length < 100 && dataVersion < 2 && !state.routines.some(function (routine) { return routine.id === OFFICE_POSTURE_ROUTINE_ID; })) {
          state.routines.push(createOfficePostureRoutine());
        }
        const writes = new Map([
          [KEY_CUSTOM_EXERCISES, JSON.stringify(state.customExercises)],
          [KEY_ROUTINES, JSON.stringify(state.routines)],
          [KEY_ACTIVE_ROUTINE, state.activeRoutineId],
          [KEY_HISTORY, JSON.stringify(state.history)],
          [KEY_DRAFT, JSON.stringify(state.draft)],
          [KEY_DATA_VERSION, '2']
        ]);
        await window.persistStorageMigration(writes, storageDatabase, storageCache, window.localStorage, writeStorageBatch);
        customExercises = state.customExercises;
        routines = state.routines;
        activeRoutineId = state.activeRoutineId;
        historyList = state.history;
        refreshRoutine();
      } catch (migrationError) {
        console.error('Pass B-migreringen kunde inte köras.', migrationError);
        customExercises = preMigrationState.customExercises;
        routines = preMigrationState.routines;
        activeRoutineId = preMigrationState.activeRoutineId;
        historyList = preMigrationState.historyList;
        refreshRoutine();
      }
      draftState = loadDraft();

      function getTopModal() {
        const visible = Array.from(document.querySelectorAll('.modal-overlay')).filter(function (overlay) {
          return !overlay.classList.contains('hidden');
        });
        return visible.length ? visible[visible.length - 1] : null;
      }

      function updateModalAccessibility() {
        const topModal = getTopModal();
        const appRoot = document.querySelector('.app-container');
        if (appRoot) {
          Array.from(appRoot.children).forEach(function (child) {
            child.inert = !!topModal && child !== topModal;
          });
        }
        Array.from(document.querySelectorAll('.modal-overlay')).forEach(function (overlay) {
          const isTop = overlay === topModal;
          overlay.setAttribute('aria-hidden', isTop ? 'false' : 'true');
          overlay.inert = !!topModal && !isTop;
        });
      }

      function modalFocusableElements(overlay) {
        return Array.from(overlay.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(function (element) {
          return !element.closest('.hidden') && !element.closest('[inert]') && element.getAttribute('aria-hidden') !== 'true';
        });
      }

      function focusModalEntry(overlay, preferredTarget) {
        const focusables = modalFocusableElements(overlay);
        const target = preferredTarget && !preferredTarget.disabled && !preferredTarget.closest('.hidden')
          ? preferredTarget
          : (focusables[0] || overlay.querySelector('[tabindex="-1"]') || overlay);
        target.focus({ preventScroll: true });
      }

      function openManagedModal(overlay, preferredTarget, returnFocusTarget) {
        if (overlay.classList.contains('hidden')) {
          modalOpeners.set(overlay, returnFocusTarget || document.activeElement);
        }
        overlay.classList.remove('hidden');
        updateModalAccessibility();
        focusModalEntry(overlay, preferredTarget);
      }

      function closeManagedModal(overlay) {
        const returnTarget = modalOpeners.get(overlay);
        modalOpeners.delete(overlay);
        overlay.classList.add('hidden');
        updateModalAccessibility();
        const topModal = getTopModal();
        if (topModal) {
          if (returnTarget && returnTarget.isConnected && !returnTarget.closest('[inert]') && !returnTarget.closest('.hidden')) {
            returnTarget.focus({ preventScroll: true });
          } else {
            focusModalEntry(topModal);
          }
        } else if (returnTarget && returnTarget.isConnected && !returnTarget.closest('.hidden')) {
          returnTarget.focus({ preventScroll: true });
        }
      }

      function closeTopModal(overlay) {
        switch (overlay.id) {
          case 'modal-overlay':
            closeConfirmModal();
            break;
          case 'routine-name-modal-overlay':
            closeRoutineNameModal();
            break;
          case 'exercise-bank-modal-overlay':
            closeExerciseBank();
            break;
          case 'exercise-detail-modal-overlay':
            closeExerciseDetail();
            break;
          case 'custom-exercise-modal-overlay':
            closeCustomExerciseModal();
            break;
          case 'backup-preview-modal-overlay':
            closeBackupPreviewModal();
            break;
          default:
            closeManagedModal(overlay);
        }
      }

      document.addEventListener('keydown', function (event) {
        const topModal = getTopModal();
        if (!topModal) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          closeTopModal(topModal);
          return;
        }
        if (event.key !== 'Tab') return;

        const focusables = modalFocusableElements(topModal);
        if (focusables.length === 0) {
          event.preventDefault();
          focusModalEntry(topModal);
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && (document.activeElement === first || !topModal.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !topModal.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }, true);

      // Ljud & Haptik
      let audioCtx = null;

      function unlockAudio() {
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          if (!audioCtx) audioCtx = new Ctx();
          if (audioCtx.state === 'suspended') {
            audioCtx.resume();
          }
        } catch (e) {
          // Ljud ej tillgängligt
        }
      }

      function triggerHaptic(pattern) {
        try {
          if (navigator && typeof navigator.vibrate === 'function') {
            navigator.vibrate(pattern);
          }
        } catch (e) {
          // Ignorera om enheten blockerar vibration
        }
      }

      const REST_CUE_SECONDS = [10, 3, 2, 1];
      const KEY_SOUND = 'op12_axel_drag_sound_v1';
      let soundEnabled = true;
      try { soundEnabled = window.localStorage.getItem(KEY_SOUND) !== 'off'; } catch (e) { /* ljud på som standard */ }

      function playCueBeep() {
        if (!soundEnabled) return;
        try {
          unlockAudio();
          if (!audioCtx) return;
          const start = audioCtx.currentTime;
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(660, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.1, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(start);
          osc.stop(start + 0.16);
        } catch (e) {
          // Ignorera ljudfel
        }
      }

      function playCompletionChime() {
        if (!soundEnabled) return;
        try {
          unlockAudio();
          if (!audioCtx) return;
          const now = audioCtx.currentTime;
          const notes = [784, 1046.5];
          notes.forEach(function (freq, i) {
            const start = now + i * 0.16;
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.001, start);
            gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(start);
            osc.stop(start + 0.24);
          });
        } catch (e) {
          // Ignorera ljudfel
        }
      }

      /**
       * Screen Wake Lock API ("Skärm vaken") för OnePlus 12
       */
      let wakeLockSentinel = null;
      let wakeLockDesired = false;

      async function requestScreenWakeLock() {
        if (!('wakeLock' in navigator)) {
          showToast('Skärmlås-API stöds inte i denna webbläsare.');
          wakeLockDesired = false;
          updateWakeLockUI();
          return;
        }
        try {
          wakeLockSentinel = await navigator.wakeLock.request('screen');
          wakeLockSentinel.addEventListener('release', function () {
            updateWakeLockUI();
          });
          updateWakeLockUI();
        } catch (err) {
          showToast('Kunde inte hålla skärmen vaken just nu.');
          updateWakeLockUI();
        }
      }

      async function releaseScreenWakeLock() {
        try {
          if (wakeLockSentinel) {
            await wakeLockSentinel.release();
            wakeLockSentinel = null;
          }
        } catch (e) {
          wakeLockSentinel = null;
        }
        updateWakeLockUI();
      }

      function updateWakeLockUI() {
        const btn = document.getElementById('wakelock-btn');
        const isActive = !!(wakeLockDesired && wakeLockSentinel && !wakeLockSentinel.released);
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }

      function updateSoundUI() {
        const btn = document.getElementById('sound-toggle-btn');
        btn.textContent = soundEnabled ? '🔊' : '🔇';
        btn.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
        btn.setAttribute('aria-label', soundEnabled ? 'Ljud på' : 'Ljud av – endast vibration');
        btn.title = soundEnabled ? 'Ljud på' : 'Ljud av – endast vibration';
      }

      document.getElementById('sound-toggle-btn').addEventListener('click', function () {
        soundEnabled = !soundEnabled;
        try { window.localStorage.setItem(KEY_SOUND, soundEnabled ? 'on' : 'off'); } catch (e) { /* ignoreras */ }
        updateSoundUI();
        if (soundEnabled) playCueBeep();
        else triggerHaptic(40);
        showToast(soundEnabled ? 'Ljud på.' : 'Ljud av – endast vibration.');
      });
      updateSoundUI();

      document.getElementById('wakelock-btn').addEventListener('click', function () {
        unlockAudio();
        wakeLockDesired = !wakeLockDesired;
        if (wakeLockDesired) {
          requestScreenWakeLock();
          showToast('Skärm vaken aktiverad.');
        } else {
          releaseScreenWakeLock();
          showToast('Skärm vaken avstängd.');
        }
      });

      /**
       * LocalStorage-hantering med try/catch-skydd
       */
      function sanitizeCustomExercises(parsed) {
        if (!Array.isArray(parsed)) return [];
        const usedIds = {};
        return parsed.slice(0, 50).map(function (item, index) {
          if (!item || typeof item !== 'object') return null;
          const name = String(item.name || '').trim().slice(0, 80);
          const focus = String(item.focus || '').trim().slice(0, 80);
          if (!name || !focus) return null;
          let idPart = String(item.id || ('exercise_' + index)).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
          if (!idPart) idPart = 'exercise_' + index;
          let id = idPart.indexOf('custom_') === 0 ? idPart : 'custom_' + idPart;
          const baseId = id;
          let duplicateSuffix = 1;
          while (usedIds[id]) {
            id = baseId + '_copy_' + duplicateSuffix;
            duplicateSuffix += 1;
          }
          usedIds[id] = true;
          const isTimed = item.timed === true;
          const defaultSets = Math.min(12, Math.max(1, Number(item.defaultSets) || 3));
          const defaultReps = isTimed
            ? TimedSet.sanitizeSeconds(item.defaultReps, 60)
            : Math.min(100, Math.max(1, Number(item.defaultReps) || 10));
          const parsedRestSeconds = Number(item.restSeconds);
          const restSeconds = Number.isFinite(parsedRestSeconds)
            ? Math.min(3600, Math.max(0, parsedRestSeconds))
            : 75;
          const knownExerciseFields = ['id','name','focus','defaultSets','defaultReps','restSeconds','optional','bankId','order','goal','custom','priority','badgeStyle','tips','timed'];
          const unknownFields = item.unknownFields && typeof item.unknownFields === 'object'
            ? JSON.parse(JSON.stringify(item.unknownFields))
            : {};
          Object.keys(item).forEach(function (key) {
            if (knownExerciseFields.indexOf(key) === -1) unknownFields[key] = item[key];
          });
          const bankId = typeof item.bankId === 'string' ? item.bankId : '';
          const bankItem = bankId ? EXERCISE_BANK.find(function (entry) { return entry.id === bankId; }) : null;
          return {
            id: id,
            order: 100 + index,
            name: name,
            focus: focus,
            priority: false,
            badgeStyle: 'badge-amber',
            goal: resolveCustomGoal(item, bankItem, defaultSets, defaultReps, isTimed),
            defaultSets: defaultSets,
            defaultReps: String(defaultReps),
            restSeconds: restSeconds,
            optional: item.optional === true,
            tips: resolveCustomTips(item, bankItem),
            custom: true,
            timed: isTimed,
            bankId: typeof item.bankId === 'string' ? item.bankId : '',
            unknownFields: unknownFields
          };
        }).filter(function (item) { return item !== null; });
      }

      function loadCustomExercises() {
        return customExercisesRepo.load();
      }

      function saveCustomExercises() {
        try {
          customExercisesRepo.save(customExercises);
          return true;
        } catch (e) {
          showToast('Kunde inte spara egna övningar i lagringen.');
          return false;
        }
      }

      function loadImportedUnknownFields() {
        try {
          const raw = appStorage.getItem(KEY_UNKNOWN_FIELDS);
          const parsed = raw ? JSON.parse(raw) : null;
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { top: {}, data: {} };
          return {
            top: parsed.top && typeof parsed.top === 'object' ? parsed.top : {},
            data: parsed.data && typeof parsed.data === 'object' ? parsed.data : {}
          };
        } catch (e) {
          return { top: {}, data: {} };
        }
      }

      function saveImportedUnknownFields() {
        try {
          appStorage.setItem(KEY_UNKNOWN_FIELDS, JSON.stringify(importedUnknownFields));
        } catch (e) {
          showToast('Kunde inte spara okända backupfält i webbläsaren.');
        }
      }

      function createCustomExerciseId() {
        let id;
        do {
          id = 'custom_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
        } while (customExercises.some(function (item) { return item.id === id; }));
        return id;
      }

      function hasCustomExerciseName(name) {
        const normalizedName = name.trim().toLocaleLowerCase('sv-SE');
        return customExercises.some(function (item) {
          return item.name.trim().toLocaleLowerCase('sv-SE') === normalizedName;
        });
      }

      function refreshRoutine() {
        ROUTINE = getRoutineExerciseList();
      }

      // Under ett pågående pass: upplägget plus passspecifika ändringar (vila, ordning, extra övningar).
      function getSessionExercises() {
        return SessionPlan.buildSessionList(ROUTINE, draftState);
      }

      function sanitizeRoutines(parsed) {
        if (!Array.isArray(parsed)) return null;
        const usedIds = {};
        const result = parsed.slice(0, 100).map(function (item, index) {
          if (!item || typeof item !== 'object') return null;
          const exerciseIds = Array.isArray(item.exerciseIds)
            ? item.exerciseIds.filter(function (id) { return typeof id === 'string'; })
            : [];
          const knownRoutineFields = ['id','name','exerciseIds','overrides','draft','unknownFields'];
          const unknownFields = item.unknownFields && typeof item.unknownFields === 'object'
            ? JSON.parse(JSON.stringify(item.unknownFields))
            : {};
          Object.keys(item).forEach(function (key) {
            if (knownRoutineFields.indexOf(key) === -1) unknownFields[key] = item[key];
          });
          const baseId = String(item.id || ('routine_' + (index + 1))).trim().slice(0, 80) || ('routine_' + (index + 1));
          let id = baseId;
          let duplicateSuffix = 1;
          while (usedIds[id]) {
            id = baseId + '_' + duplicateSuffix;
            duplicateSuffix += 1;
          }
          usedIds[id] = true;
          return {
            id: id,
            name: String(item.name || '').trim().slice(0, 60) || ('Träningsupplägg ' + (index + 1)),
            exerciseIds: exerciseIds.filter(function (exerciseId, exerciseIndex) {
              return exerciseIds.indexOf(exerciseId) === exerciseIndex;
            }),
            overrides: item.overrides && typeof item.overrides === 'object' ? item.overrides : {},
            draft: item.draft && typeof item.draft === 'object' ? item.draft : null,
            unknownFields: unknownFields
          };
        }).filter(function (item) { return item !== null; });
        return result.length > 0 ? result : null;
      }

      function createDefaultRoutine() {
        const exerciseIds = BUILTIN_ROUTINE.map(function (item) { return item.id; });
        customExercises.forEach(function (item) { exerciseIds.push(item.id); });
        return {
          id: 'routine_axel_drag',
          name: 'Axel- & Dragpass',
          exerciseIds: exerciseIds,
          overrides: {},
          draft: null,
          unknownFields: {}
        };
      }

      function loadRoutines() {
        return routinesRepo.load();
      }

      function saveRoutines() {
        try {
          routinesRepo.save(routines);
        } catch (e) {
          showToast('Kunde inte spara träningsuppläggen.');
        }
      }

      function loadActiveRoutineId() {
        try {
          const saved = appStorage.getItem(KEY_ACTIVE_ROUTINE);
          if (saved && routines.some(function (item) { return item.id === saved; })) return saved;
        } catch (e) {}
        return routines[0].id;
      }

      function saveActiveRoutineId() {
        try {
          appStorage.setItem(KEY_ACTIVE_ROUTINE, activeRoutineId);
        } catch (e) {
          console.error('Kunde inte spara valt träningsupplägg.', e);
          showToast('Kunde inte spara valt träningsupplägg lokalt.');
        }
      }

      function getActiveRoutine() {
        return routines.find(function (item) { return item.id === activeRoutineId; }) || routines[0];
      }

      function createRoutineId() {
        let id;
        do {
          id = 'routine_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
        } while (routines.some(function (item) { return item.id === id; }));
        return id;
      }

      function getRoutineExerciseList() {
        const routine = getActiveRoutine();
        if (!routine) return BUILTIN_ROUTINE.concat(PRESET_EXERCISES, customExercises);
        const available = BUILTIN_ROUTINE.concat(PRESET_EXERCISES, customExercises);
        const exerciseIds = Array.isArray(routine.exerciseIds) ? routine.exerciseIds : [];
        const overrides = routine.overrides || {};
        return exerciseIds.map(function (exerciseId) {
          const source = available.find(function (item) { return item.id === exerciseId; });
          if (!source) return null;
          const clone = Object.assign({}, source);
          const override = overrides[exerciseId];
          if (override && typeof override === 'object') {
            ['name', 'focus', 'goal', 'defaultSets', 'defaultReps', 'restSeconds', 'optional', 'priority'].forEach(function (field) {
              if (!Object.prototype.hasOwnProperty.call(override, field)) return;
              if ((field === 'optional' || field === 'priority') && typeof override[field] !== 'boolean') return;
              if (field === 'restSeconds') {
                const restSeconds = Number(override[field]);
                if (Number.isFinite(restSeconds) && restSeconds >= 0 && restSeconds <= 3600) {
                  clone[field] = restSeconds;
                }
                return;
              }
              clone[field] = override[field];
            });
          }
          return clone;
        }).filter(function (item) { return item !== null; }).map(function (item, index) {
          item.order = index + 1;
          return item;
        });
      }

      function renderRoutineSelect() {
        const select = document.getElementById('routine-select');
        if (!select) return;
        select.innerHTML = routines.map(function (routine) {
          return '<option value="' + escapeHtml(routine.id) + '">' + escapeHtml(routine.name) + '</option>';
        }).join('');
        select.value = activeRoutineId;
      }

      let routineNameMode = 'create';

      function openRoutineNameModal(mode) {
        routineNameMode = mode;
        const routine = getActiveRoutine();
        document.getElementById('routine-name-heading').textContent =
          mode === 'rename' ? 'Byt namn på upplägg' :
          mode === 'duplicate' ? 'Kopiera träningsupplägg' :
          'Skapa nytt pass';
        document.getElementById('routine-name-input').value =
          mode === 'rename' && routine ? routine.name :
          mode === 'duplicate' && routine ? (routine.name + ' – kopia').slice(0, 60) :
          '';
        document.getElementById('routine-name-help').textContent =
          mode === 'rename'
            ? 'Endast namnet ändras. Övningar, inställningar och sparad historik påverkas inte.'
            : mode === 'duplicate'
              ? 'Originalet lämnas kvar. Kopian får samma övningar och inställningar, men ett nytt passutkast.'
              : 'Det nya upplägget börjar utan övningar. Du kan lägga till dem från övningsbanken eller redigera upplägget.';
        document.getElementById('routine-name-submit-btn').textContent =
          mode === 'rename' ? 'Spara nytt namn' :
          mode === 'duplicate' ? 'Skapa kopia' :
          'Skapa nytt pass';
        openManagedModal(
          document.getElementById('routine-name-modal-overlay'),
          document.getElementById('routine-name-input')
        );
      }

      function closeRoutineNameModal() {
        closeManagedModal(document.getElementById('routine-name-modal-overlay'));
      }

      function switchActiveRoutine(routineId) {
        if (!routines.some(function (item) { return item.id === routineId; })) return;
        appStorage.flush().catch(function () {});
        activeRoutineId = routineId;
        saveActiveRoutineId();
        refreshRoutine();
        const routine = getActiveRoutine();
        draftState = normalizeDraft(routine && routine.draft ? routine.draft : buildFreshDraft(true));
        saveDraft();
        renderRoutineSelect();
        renderWorkoutPanel();
        showToast('Träningsupplägg valt.');
      }

      function getExerciseDetail(exercise) {
        if (!exercise) return null;
        if (exercise.category && exercise.evidenceText) {
          return {
            name: exercise.name,
            english: exercise.english || '',
            evidence: exercise.evidence || '★★☆☆☆',
            evidenceText: exercise.evidenceText || '',
            settings: exercise.settings || '',
            execution: exercise.execution || '',
            feeling: exercise.feeling || '',
            primary: exercise.primary || '',
            secondary: exercise.secondary || '',
            setsReps: exercise.setsReps || '',
            restSeconds: exercise.restSeconds,
            mistake: exercise.mistake || ''
          };
        }
        if (exercise.details) {
          return {
            name: exercise.name,
            english: exercise.details.english || '',
            evidence: exercise.details.evidence || '★★☆☆☆',
            evidenceText: exercise.details.evidenceText || '',
            settings: exercise.details.settings || '',
            execution: exercise.details.execution || '',
            feeling: exercise.details.feeling || '',
            primary: exercise.details.primary || exercise.focus || '',
            secondary: exercise.details.secondary || '',
            setsReps: exercise.details.setsReps || exercise.goal || '',
            restSeconds: exercise.restSeconds,
            mistake: exercise.details.mistake || exercise.mistake || ''
          };
        }
        const bankItem = exercise.bankId
          ? EXERCISE_BANK.find(function (item) { return item.id === exercise.bankId; })
          : null;
        if (bankItem) {
          return {
            name: exercise.goal || exercise.defaultSets ? exercise.name : bankItem.name,
            english: bankItem.english,
            evidence: bankItem.evidence,
            evidenceText: bankItem.evidenceText,
            settings: bankItem.settings,
            execution: bankItem.execution,
            feeling: bankItem.feeling,
            primary: bankItem.primary,
            secondary: bankItem.secondary,
            mistake: bankItem.mistake || '',
            setsReps: exercise.goal || bankItem.setsReps,
            restSeconds: exercise.restSeconds !== undefined ? exercise.restSeconds : bankItem.restSeconds
          };
        }
        return {
          name: exercise.name,
          english: '',
          evidence: '★★★☆☆',
          evidenceText: 'Grundläggande övningsdata. Full evidensgranskning saknas för denna egen eller variantövning.',
          settings: 'Anpassa inställningar till din utrustning och rörelsefrihet.',
          execution: exercise.tips || 'Utför övningen kontrollerat genom hela rörelsebanan.',
          feeling: 'Kontrollera muskelkänsla och teknik under hela setet.',
          primary: exercise.focus || 'Ej specificerat',
          secondary: '',
          setsReps: exercise.goal || (exercise.defaultSets + ' set × ' + exercise.defaultReps + ' reps'),
          restSeconds: exercise.restSeconds,
          mistake: ''
        };
      }

      let detailAddBankExercise = null;
      let detailPermanentDeleteExercise = null;

      function openExerciseDetail(exercise, allowAddFromBank) {
        const detail = getExerciseDetail(exercise);
        if (!detail) return;
        detailAddBankExercise = allowAddFromBank ? exercise : null;
        detailPermanentDeleteExercise = exercise && exercise.custom ? exercise : null;
        document.getElementById('exercise-detail-name').textContent = detail.name;
        document.getElementById('exercise-detail-english').textContent =
          (detail.english ? detail.english + ' · ' : '') + detail.evidence;
        document.getElementById('exercise-detail-content').innerHTML =
          '<div class="detail-section"><h4>Vetenskaplig evidens</h4><p>' + escapeHtml(detail.evidenceText) + '</p></div>' +
          '<div class="detail-section"><h4>Inställningar &amp; riktning</h4><p>' + escapeHtml(detail.settings) + '</p></div>' +
          '<div class="detail-section"><h4>Utförande &amp; känsla</h4><p><strong>Utförande:</strong> ' + escapeHtml(detail.execution) + '\n<strong>Känsla:</strong> ' + escapeHtml(detail.feeling) + '</p></div>' +
          (detail.mistake ? '<div class="detail-section"><h4>Vanligt fel</h4><p>' + escapeHtml(detail.mistake) + '</p></div>' : '') +
          '<div class="detail-section"><h4>Primära muskler</h4><p>' + escapeHtml(detail.primary) + '</p></div>' +
          '<div class="detail-section"><h4>Sekundära muskler</h4><p>' + escapeHtml(detail.secondary || 'Inga angivna sekundära muskler.') + '</p></div>' +
          '<div class="detail-section"><h4>Set &amp; reps</h4><p>' + escapeHtml(detail.setsReps) + ' · Vila: ' + escapeHtml(formatRestHuman(detail.restSeconds || 75)) + '</p></div>';
        const addBtn = document.getElementById('exercise-detail-add-btn');
        addBtn.classList.toggle('hidden', !allowAddFromBank);
        document.getElementById('exercise-detail-delete-btn').classList.toggle('hidden', !detailPermanentDeleteExercise);
        openManagedModal(
          document.getElementById('exercise-detail-modal-overlay'),
          document.getElementById('exercise-detail-name')
        );
      }

      function closeExerciseDetail() {
        closeManagedModal(document.getElementById('exercise-detail-modal-overlay'));
        detailAddBankExercise = null;
        detailPermanentDeleteExercise = null;
      }

      function renderExerciseBank() {
        const search = document.getElementById('exercise-bank-search').value.trim().toLowerCase();
        const category = document.getElementById('exercise-bank-category').value;
        const bankItems = EXERCISE_BANK.concat(customExercises.map(function (exercise) {
          return {
            id: exercise.id,
            category: 'Egna övningar',
            name: exercise.name,
            english: '',
            evidence: 'Egen',
            primary: exercise.focus || '',
            secondary: '',
            setsReps: exercise.defaultSets + ' set × ' + exercise.defaultReps + ' reps',
            custom: true
          };
        }));
        const filtered = bankItems.filter(function (item) {
          const matchesCategory = !category || item.category === category;
          const haystack = [item.name, item.english || '', item.category, item.primary || '', item.secondary || ''].join(' ').toLowerCase();
          return matchesCategory && (!search || haystack.includes(search));
        });
        const list = document.getElementById('exercise-bank-list');
        list.innerHTML = filtered.map(function (item) {
          return (
            '<button type="button" class="bank-item" data-bank-id="' + escapeHtml(item.id) + '">' +
              '<span class="bank-item-name">' + escapeHtml(item.name) + '</span>' +
              '<span class="bank-item-meta">' +
                '<span>' + escapeHtml(item.category) + '</span>' +
                '<span class="evidence-stars">' + escapeHtml(item.evidence) + '</span>' +
                '<span>' + escapeHtml(item.setsReps) + '</span>' +
              '</span>' +
            '</button>'
          );
        }).join('') || '<div class="optional-inactive-card">Inga övningar matchar sökningen.</div>';
        list.scrollTop = 0;
      }

      let bankMode = 'routine';

      function openExerciseBank(mode) {
        bankMode = mode === 'session' ? 'session' : 'routine';
        document.getElementById('exercise-detail-add-btn').textContent =
          bankMode === 'session' ? 'Lägg till i dagens pass' : 'Lägg till i upplägget';
        const categorySelect = document.getElementById('exercise-bank-category');
        while (categorySelect.options.length > 1) categorySelect.remove(1);
        const categories = [];
        EXERCISE_BANK.forEach(function (item) {
          if (!categories.includes(item.category)) categories.push(item.category);
        });
        if (customExercises.length > 0) categories.push('Egna övningar');
        categories.forEach(function (category) {
          const option = document.createElement('option');
          option.value = category;
          option.textContent = category;
          categorySelect.appendChild(option);
        });
        document.getElementById('exercise-bank-search').value = '';
        categorySelect.value = '';
        renderExerciseBank();
        openManagedModal(
          document.getElementById('exercise-bank-modal-overlay'),
          document.getElementById('exercise-bank-heading')
        );
      }

      function closeExerciseBank() {
        closeManagedModal(document.getElementById('exercise-bank-modal-overlay'));
      }

      // Lägger till en övning enbart i det pågående passet – upplägget och egna övningar ändras inte.
      function addSessionExercise(bankItem) {
        if (!bankItem || !draftState.active) return;
        const known = BUILTIN_ROUTINE.concat(PRESET_EXERCISES, customExercises);
        const source = known.find(function (item) { return item.id === bankItem.id; }) ||
          known.find(function (item) { return item.bankId === bankItem.id; });
        const sessionList = getSessionExercises();
        const alreadyInSession = sessionList.some(function (item) {
          return item.id === bankItem.id || item.bankId === bankItem.id || (source && item.id === source.id);
        });
        closeExerciseDetail();
        closeExerciseBank();
        if (alreadyInSession) {
          showToast('Övningen finns redan i dagens pass.');
          return;
        }
        if (draftState.extraExercises.length >= SessionPlan.MAX_EXTRA_EXERCISES) {
          showToast('Högst ' + SessionPlan.MAX_EXTRA_EXERCISES + ' extra övningar kan läggas till.');
          return;
        }
        let extra;
        if (source) {
          extra = Object.assign({}, source, { optional: false });
        } else {
          const defaults = defaultsFromSetsReps(bankItem.setsReps);
          extra = {
            id: 'session_' + bankItem.id,
            name: bankItem.name,
            focus: bankItem.category,
            priority: false,
            badgeStyle: 'badge-amber',
            goal: goalFromSetsReps(bankItem.setsReps),
            defaultSets: defaults.sets,
            defaultReps: String(defaults.reps),
            restSeconds: bankItem.restSeconds,
            optional: false,
            tips: bankItem.execution,
            timed: bankItem.timed === true,
            bankId: bankItem.id
          };
        }
        draftState.extraExercises.push(extra);
        draftState.exercises[extra.id] = buildExerciseDraft(extra, true);
        draftState.order = sessionList.map(function (item) { return item.id; }).concat(extra.id);
        saveDraft();
        renderWorkoutPanel();
        showToast('Övning tillagd i dagens pass.');
      }

      function addExistingExerciseToWorkout(exercise) {
        if (bankMode === 'session') {
          addSessionExercise(exercise);
          return;
        }
        const activeRoutine = getActiveRoutine();
        if (!activeRoutine) return;
        if (activeRoutine.exerciseIds.indexOf(exercise.id) !== -1) {
          showToast('Övningen finns redan i det här upplägget.');
          closeExerciseDetail();
          closeExerciseBank();
          return;
        }
        activeRoutine.exerciseIds.push(exercise.id);
        activeRoutine.overrides = activeRoutine.overrides || {};
        const existingOverride = activeRoutine.overrides[exercise.id] && typeof activeRoutine.overrides[exercise.id] === 'object'
          ? activeRoutine.overrides[exercise.id]
          : {};
        activeRoutine.overrides[exercise.id] = Object.assign({}, existingOverride, {
          optional: exercise.custom ? exercise.optional === true : false,
          included: true
        });
        saveRoutines();
        refreshRoutine();
        if (!draftState.exercises[exercise.id]) {
          draftState.exercises[exercise.id] = buildFreshDraft(true).exercises[exercise.id];
        }
        saveDraft();
        closeExerciseDetail();
        closeExerciseBank();
        renderWorkoutPanel();
        showToast('Övning tillagd i upplägget.');
      }

      function addBankExerciseToWorkout(bankItem) {
        if (!bankItem) return;
        if (bankMode === 'session') {
          addSessionExercise(bankItem);
          return;
        }
        const activeRoutine = getActiveRoutine();
        if (!activeRoutine) return;
        const alreadyInRoutine = activeRoutine.exerciseIds.some(function (id) {
          const exercise = BUILTIN_ROUTINE.concat(PRESET_EXERCISES, customExercises).find(function (item) { return item.id === id; });
          return exercise && (exercise.id === bankItem.id || exercise.bankId === bankItem.id);
        });
        if (alreadyInRoutine) {
          showToast('Övningen finns redan i det här upplägget.');
          closeExerciseDetail();
          closeExerciseBank();
          return;
        }

        let selected = BUILTIN_ROUTINE.find(function (item) { return item.bankId === bankItem.id; });
        if (!selected) selected = PRESET_EXERCISES.find(function (item) { return item.bankId === bankItem.id; });
        if (!selected) {
          selected = customExercises.find(function (item) { return item.id === bankItem.id || item.bankId === bankItem.id; });
        }
        if (selected) {
          addExistingExerciseToWorkout(selected);
          return;
        }

        if (customExercises.length >= 50) {
          showToast('Högst 50 egna övningar kan sparas.');
          return;
        }
        const defaults = defaultsFromSetsReps(bankItem.setsReps);
        const id = createCustomExerciseId();
        const exercise = {
          id: id,
          order: 100 + customExercises.length,
          name: bankItem.name,
          focus: bankItem.category,
          priority: false,
          badgeStyle: 'badge-amber',
          goal: goalFromSetsReps(bankItem.setsReps),
          defaultSets: defaults.sets,
          defaultReps: String(defaults.reps),
          restSeconds: bankItem.restSeconds,
          optional: false,
          tips: bankItem.execution,
          custom: true,
          timed: bankItem.timed === true,
          bankId: bankItem.id
        };
        customExercises.push(exercise);
        if (!saveCustomExercises()) {
          customExercises.pop();
          return;
        }
        if (activeRoutine && activeRoutine.exerciseIds.indexOf(id) === -1) {
          activeRoutine.exerciseIds.push(id);
          activeRoutine.overrides = activeRoutine.overrides || {};
          activeRoutine.overrides[id] = { optional: false, included: true };
          saveRoutines();
        }
        refreshRoutine();
        const fresh = buildFreshDraft(true);
        draftState.exercises[id] = fresh.exercises[id];
        saveDraft();
        closeExerciseDetail();
        closeExerciseBank();
        renderWorkoutPanel();
        showToast('Övningen tillagd i dagens pass.');
      }

      function loadHistory() {
        return historyRepo.load();
      }

      function saveHistory() {
        try {
          historyRepo.save(historyList);
        } catch (e) {
          showToast('Kunde inte spara historik i lagringen.');
        }
      }

      function getLatestSavedSets(exerciseId) {
        for (let i = 0; i < historyList.length; i++) {
          const entry = historyList[i];
          if (!entry || !Array.isArray(entry.exercises)) continue;
          const match = entry.exercises.find(function (x) { return x.id === exerciseId; });
          if (match && Array.isArray(match.sets) && match.sets.length > 0) {
            return match.sets;
          }
        }
        return null;
      }

      function buildExerciseDraft(ex, useHistoryPrefill) {
        const prevSets = useHistoryPrefill ? getLatestSavedSets(ex.id) : null;
        const hasPrev = !!(prevSets && prevSets.length > 0);
        const count = hasPrev ? Math.max(ex.defaultSets, prevSets.length) : ex.defaultSets;
        const setsArr = [];

        for (let i = 0; i < count; i++) {
          if (hasPrev) {
            const ref = prevSets[i] || prevSets[prevSets.length - 1];
            setsArr.push({
              weight: ref && ref.weight !== undefined ? formatDisplayWeight(ref.weight) : '',
              reps: ref && ref.reps !== undefined ? String(ref.reps) : ex.defaultReps,
              done: false
            });
          } else {
            setsArr.push({
              weight: isBodyweightExercise(ex) ? '0' : '',
              reps: ex.defaultReps,
              done: false
            });
          }
        }

        return {
          included: !ex.optional,
          started: false,
          prefilled: hasPrev,
          sets: setsArr
        };
      }

      function buildFreshDraft(useHistoryPrefill) {
        const exercisesMap = {};
        ROUTINE.forEach(function (ex) {
          exercisesMap[ex.id] = buildExerciseDraft(ex, useHistoryPrefill);
        });

        return {
          sessionStartedAt: null,
          active: false,
          restOverrides: {},
          order: null,
          extraExercises: [],
          exercises: exercisesMap
        };
      }

      function normalizeDraft(parsed) {
        const fallback = buildFreshDraft(true);
        if (!parsed || typeof parsed !== 'object' || !parsed.exercises ||
            typeof parsed.exercises !== 'object' || Array.isArray(parsed.exercises)) {
          return fallback;
        }

        const hasTimer = Number.isFinite(parsed.sessionStartedAt);
        const session = SessionPlan.normalizeSession(parsed, hasTimer);
        const exercises = {};
        const knownIds = {};
        ROUTINE.forEach(function (ex) { knownIds[ex.id] = true; });
        const draftExercises = ROUTINE.concat(session.extraExercises.filter(function (ex) { return !knownIds[ex.id]; }));
        draftExercises.forEach(function (ex) {
          const item = parsed.exercises[ex.id];
          const fallbackExercise = fallback.exercises[ex.id] || buildExerciseDraft(ex, true);
          if (!item || typeof item !== 'object' || !Array.isArray(item.sets) || item.sets.length === 0) {
            exercises[ex.id] = fallbackExercise;
            return;
          }
          const normalizedSets = item.sets.map(function (set) {
            const normalizedSet = {
              weight: set && set.weight !== undefined ? formatDisplayWeight(set.weight) : '',
              reps: set && set.reps !== undefined ? String(set.reps) : ex.defaultReps,
              done: !!(set && set.done)
            };
            const timerStartedAt = ex.timed && !normalizedSet.done && set
              ? TimedSet.normalizeTimerStartedAt(set.timerStartedAt)
              : null;
            if (timerStartedAt !== null) {
              normalizedSet.timerStartedAt = timerStartedAt;
              normalizedSet.timerDuration = TimedSet.sanitizeSeconds(set.timerDuration, TimedSet.sanitizeSeconds(normalizedSet.reps));
            }
            return normalizedSet;
          });
          exercises[ex.id] = {
            included: typeof item.included === 'boolean' ? item.included : fallbackExercise.included,
            started: item.started === true || normalizedSets.some(function (set) { return set.done; }),
            prefilled: item.prefilled === true,
            sets: normalizedSets
          };
        });

        return {
          sessionStartedAt: hasTimer && session.active ? parsed.sessionStartedAt : null,
          active: session.active,
          restOverrides: session.restOverrides,
          order: session.order,
          extraExercises: session.extraExercises,
          exercises: exercises
        };
      }

      function loadDraft() {
        const routine = getActiveRoutine();
        let parsed = routine && routine.draft ? routine.draft : null;
        try {
          if (!parsed) {
            const raw = appStorage.getItem(KEY_DRAFT);
            parsed = raw ? JSON.parse(raw) : null;
          }
        } catch (e) {
          parsed = null;
        }
        const normalized = normalizeDraft(parsed);
        if (routine) {
          routine.draft = normalized;
          saveRoutines();
        }
        return normalized;
      }

      function saveDraft() {
        try {
          appStorage.setItem(KEY_DRAFT, JSON.stringify(draftState));
          const routine = getActiveRoutine();
          if (routine) {
            routine.draft = draftState;
            saveRoutines();
          }
        } catch (error) {
          console.error('Kunde inte spara träningsutkastet.', error);
          showToast('Kunde inte spara träningspasset lokalt.');
        }
      }

      function flushAppState() {
        if (viewSaveTimerId !== null) {
          window.clearTimeout(viewSaveTimerId);
          viewSaveTimerId = null;
        }
        saveViewState();
        return appStorage.flush().catch(function () {});
      }

      function ensureSessionTimerStarted() {
        if (!draftState.sessionStartedAt) {
          draftState.sessionStartedAt = Date.now();
          saveDraft();
        }
        startSessionClock();
      }

      /**
       * Aktiv passtid i headern (wall-clock baserad)
       */
      function updateElapsedSessionClock() {
        const el = document.getElementById('elapsed-timer');
        const pill = el.closest('.session-pill');
        if (pill) {
          pill.classList.toggle('hidden', !draftState.sessionStartedAt);
          if (pill.previousElementSibling) pill.previousElementSibling.classList.toggle('hidden', !draftState.sessionStartedAt);
        }
        if (!draftState.sessionStartedAt) {
          el.textContent = '00:00';
          if (sessionClockIntervalId !== null) {
            window.clearInterval(sessionClockIntervalId);
            sessionClockIntervalId = null;
          }
          return;
        }
        const diffSec = Math.max(0, Math.floor((Date.now() - draftState.sessionStartedAt) / 1000));
        el.textContent = formatElapsedMMSS(diffSec);
      }

      function startSessionClock() {
        updateElapsedSessionClock();
        if (sessionClockIntervalId === null) {
          sessionClockIntervalId = window.setInterval(updateElapsedSessionClock, 1000);
        }
      }

      /**
       * Bakgrundssäker Wall-Clock Vilotimer (överlever låst skärm på OxygenOS)
       */
      let restTimer = {
        active: false,
        paused: false,
        totalSeconds: 0,
        endAt: 0,
        remainingMsWhenPaused: 0,
        exerciseName: '',
        signaled: false,
        lastCue: Infinity,
        generation: 0,
        backgroundCompletedAt: null,
        backgroundReturnNotified: false
      };
      let restTickId = null;
      let restBackgroundTimeoutId = null;
      let restNotificationEnabled = appStorage.getItem(KEY_REST_NOTIFICATION) === '1';

      function getRestLateSeconds(endAt, now) {
        const lateMs = now - endAt;
        return lateMs > 5000 ? Math.floor(lateMs / 1000) : 0;
      }

      function getRestLateMessage(endAt, now) {
        const lateSeconds = getRestLateSeconds(endAt, now);
        return lateSeconds > 0
          ? 'Vilan tog slut för ' + formatElapsedMMSS(lateSeconds) + ' sedan'
          : '';
      }

      function clearRestBackgroundTimeout() {
        if (restBackgroundTimeoutId !== null) {
          window.clearTimeout(restBackgroundTimeoutId);
          restBackgroundTimeoutId = null;
        }
      }

      function showRestNotification(generation, endAt) {
        if (!restNotificationEnabled || restTimer.generation !== generation ||
            restTimer.backgroundCompletedAt !== endAt) return;
        if (!('Notification' in window) || Notification.permission !== 'granted') return;
        if (!('serviceWorker' in navigator)) return;
        navigator.serviceWorker.ready.then(function (registration) {
          if (!restNotificationEnabled || restTimer.generation !== generation ||
              restTimer.backgroundCompletedAt !== endAt) return;
          if (!registration || typeof registration.showNotification !== 'function') return;
          registration.showNotification('Vilan är klar', {
            body: 'Fortsätt passet.',
            tag: 'axel-dragpass-rest-' + generation,
            renotify: false
          }).catch(function (error) {
            console.error('Kunde inte visa vilavisering.', error);
          });
        }).catch(function (error) {
          console.error('Kunde inte hämta service worker för vilavisering.', error);
        });
      }

      function startRestBackgroundTimeout() {
        clearRestBackgroundTimeout();
        if (!restTimer.active || restTimer.paused || document.visibilityState === 'visible') return;
        const generation = restTimer.generation;
        const remaining = getRestRemainingMs();
        if (remaining <= 0) {
          completeRestTimer(true, generation);
          return;
        }
        restBackgroundTimeoutId = window.setTimeout(function () {
          restBackgroundTimeoutId = null;
          completeRestTimer(true, generation);
        }, remaining + 20);
      }

      function invalidateRestTimerCallbacks() {
        restTimer.generation += 1;
        restTimer.backgroundCompletedAt = null;
        restTimer.backgroundReturnNotified = false;
        restTimer.signaled = false;
        restTimer.lastCue = Infinity;
        clearRestBackgroundTimeout();
      }

      function startRestTimerTicks() {
        if (restTickId !== null || !restTimer.active || restTimer.paused ||
            document.visibilityState !== 'visible') return;
        restTickId = window.setInterval(syncRestTimerDisplay, 1000);
      }

      function startRestTimer(durationSeconds, exerciseName) {
        if (durationSeconds <= 0) {
          stopRestTimer();
          return;
        }
        unlockAudio();
        clearRestBackgroundTimeout();
        if (restTickId) {
          clearInterval(restTickId);
          restTickId = null;
        }

        invalidateRestTimerCallbacks();
        restTimer.active = true;
        restTimer.paused = false;
        restTimer.totalSeconds = durationSeconds;
        restTimer.endAt = Date.now() + durationSeconds * 1000;
        restTimer.remainingMsWhenPaused = durationSeconds * 1000;
        restTimer.exerciseName = exerciseName;
        restTimer.signaled = false;

        document.getElementById('rest-timer-wrap').classList.remove('hidden');
        syncRestTimerDisplay();

        startRestTimerTicks();
        if (!wakeLockDesired && appStorage.getItem(KEY_REST_TIP) !== '1') {
          appStorage.setItem(KEY_REST_TIP, '1');
          showToast('Tips: slå på Skärm vaken för säker signal.');
        }
      }

      function getRestRemainingMs() {
        if (!restTimer.active) return 0;
        if (restTimer.paused) return Math.max(0, restTimer.remainingMsWhenPaused);
        return Math.max(0, restTimer.endAt - Date.now());
      }

      function syncRestTimerDisplay() {
        if (!restTimer.active) {
          if (restTimer.backgroundCompletedAt !== null && !restTimer.backgroundReturnNotified) {
            const lateMessage = getRestLateMessage(restTimer.backgroundCompletedAt, Date.now());
            restTimer.backgroundReturnNotified = true;
            if (lateMessage) showToast(lateMessage);
          }
          return;
        }

        const remMs = getRestRemainingMs();
        const remSec = Math.ceil(remMs / 1000);

        document.getElementById('rest-ex-label').textContent =
          (restTimer.paused ? 'Pausad • ' : 'Vila • ') + restTimer.exerciseName;
        document.getElementById('rest-clock-display').textContent = formatMMSS(remSec);

        const totalMs = Math.max(1000, restTimer.totalSeconds * 1000);
        const pct = Math.max(0, Math.min(100, (remMs / totalMs) * 100));
        document.getElementById('rest-progress-fill').style.transform = 'scaleX(' + (pct / 100) + ')';
        document.getElementById('rest-pause-btn').textContent = restTimer.paused ? 'Fortsätt' : 'Pausa';

        // Förvarning: 1 signal vid 10 s kvar, sedan 3-2-1 inför nästa set
        if (!restTimer.paused && remMs > 0 && REST_CUE_SECONDS.indexOf(remSec) !== -1 &&
            remSec < restTimer.totalSeconds && remSec < restTimer.lastCue) {
          restTimer.lastCue = remSec;
          playCueBeep();
          triggerHaptic(remSec === REST_CUE_SECONDS[0] ? [80] : [50]);
        }
        if (!restTimer.paused && remMs <= 0) {
          const lateMessage = getRestLateMessage(restTimer.endAt, Date.now());
          if (lateMessage) {
            restTimer.signaled = true;
            restTimer.backgroundCompletedAt = restTimer.endAt;
            restTimer.backgroundReturnNotified = true;
            stopRestTimer(false);
            showToast(lateMessage);
          } else {
            completeRestTimer();
          }
        }
      }

      function completeRestTimer(fromBackground, generation) {
        if (restTimer.signaled || (generation !== undefined && generation !== restTimer.generation)) return;
        if (fromBackground) {
          if (!restTimer.active || restTimer.paused || Date.now() < restTimer.endAt) return;
          restTimer.signaled = true;
          restTimer.backgroundCompletedAt = restTimer.endAt;
          restTimer.backgroundReturnNotified = false;
          showRestNotification(restTimer.generation, restTimer.endAt);
          stopRestTimer(false);
        } else {
          restTimer.signaled = true;
          restTimer.backgroundCompletedAt = null;
          restTimer.backgroundReturnNotified = false;
          stopRestTimer(false);
          playCompletionChime();
          triggerHaptic([120, 70, 120]);
          showToast('Vilan är klar – fortsätt passet!');
        }
      }

      function adjustRestTimer(deltaSeconds) {
        if (!restTimer.active) return;
        invalidateRestTimerCallbacks();
        const deltaMs = deltaSeconds * 1000;
        if (restTimer.paused) {
          restTimer.remainingMsWhenPaused = Math.max(0, restTimer.remainingMsWhenPaused + deltaMs);
          if (restTimer.remainingMsWhenPaused > restTimer.totalSeconds * 1000) {
            restTimer.totalSeconds = Math.ceil(restTimer.remainingMsWhenPaused / 1000);
          }
        } else {
          const nextEnd = restTimer.endAt + deltaMs;
          const nextRemMs = nextEnd - Date.now();
          if (nextRemMs <= 0) {
            completeRestTimer();
            return;
          }
          restTimer.endAt = nextEnd;
          if (nextRemMs > restTimer.totalSeconds * 1000) {
            restTimer.totalSeconds = Math.ceil(nextRemMs / 1000);
          }
        }
        syncRestTimerDisplay();
        startRestBackgroundTimeout();
      }

      function togglePauseRestTimer() {
        if (!restTimer.active) return;
        invalidateRestTimerCallbacks();
        if (restTimer.paused) {
          restTimer.paused = false;
          restTimer.endAt = Date.now() + restTimer.remainingMsWhenPaused;
          startRestTimerTicks();
        } else {
          restTimer.remainingMsWhenPaused = Math.max(0, restTimer.endAt - Date.now());
          restTimer.paused = true;
          if (restTickId !== null) {
            window.clearInterval(restTickId);
            restTickId = null;
          }
        }
        syncRestTimerDisplay();
        if (!restTimer.paused) startRestBackgroundTimeout();
      }

      function stopRestTimer(invalidatePendingNotification) {
        if (invalidatePendingNotification !== false) {
          invalidateRestTimerCallbacks();
        } else clearRestBackgroundTimeout();
        if (restTickId) {
          clearInterval(restTickId);
          restTickId = null;
        }
        restTimer.active = false;
        restTimer.paused = false;
        document.getElementById('rest-timer-wrap').classList.add('hidden');
      }

      document.getElementById('rest-minus-btn').addEventListener('click', function () { adjustRestTimer(-15); });
      document.getElementById('rest-plus-btn').addEventListener('click', function () { adjustRestTimer(15); });
      document.getElementById('rest-pause-btn').addEventListener('click', togglePauseRestTimer);
      document.getElementById('rest-skip-btn').addEventListener('click', stopRestTimer);
      const restNotificationToggle = document.getElementById('rest-notification-toggle');
      restNotificationToggle.checked = restNotificationEnabled;
      restNotificationToggle.addEventListener('change', function () {
        if (!restNotificationToggle.checked) {
          restNotificationEnabled = false;
          appStorage.setItem(KEY_REST_NOTIFICATION, '0');
          return;
        }
        if (!('Notification' in window)) {
          restNotificationToggle.checked = false;
          showToast('Aviseringar stöds inte i denna webbläsare.');
          return;
        }
        if (Notification.permission === 'granted') {
          restNotificationEnabled = true;
          appStorage.setItem(KEY_REST_NOTIFICATION, '1');
          return;
        }
        if (Notification.permission === 'denied') {
          restNotificationToggle.checked = false;
          restNotificationEnabled = false;
          appStorage.setItem(KEY_REST_NOTIFICATION, '0');
          showToast('Aviseringar är nekade i webbläsarens inställningar.');
          return;
        }
        Notification.requestPermission().then(function (permission) {
          restNotificationEnabled = permission === 'granted';
          restNotificationToggle.checked = restNotificationEnabled;
          appStorage.setItem(KEY_REST_NOTIFICATION, restNotificationEnabled ? '1' : '0');
        }).catch(function () {
          restNotificationToggle.checked = false;
          restNotificationEnabled = false;
          appStorage.setItem(KEY_REST_NOTIFICATION, '0');
        });
      });

      // Låt wall-clock-timern gå i bakgrunden utan ett aktivt intervall.
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') {
          clearRestBackgroundTimeout();
          syncRestTimerDisplay();
          startRestTimerTicks();
          if (draftState.sessionStartedAt) startSessionClock();
          if (wakeLockDesired && (!wakeLockSentinel || wakeLockSentinel.released)) {
            requestScreenWakeLock();
          }
        } else {
          flushAppState();
          startRestBackgroundTimeout();
          if (restTickId !== null) {
            window.clearInterval(restTickId);
            restTickId = null;
          }
          if (sessionClockIntervalId !== null) {
            window.clearInterval(sessionClockIntervalId);
            sessionClockIntervalId = null;
          }
          releaseScreenWakeLock();
        }
      });

      window.addEventListener('focus', function () {
        syncRestTimerDisplay();
        if (draftState.sessionStartedAt) startSessionClock();
      });

      /**
       * Progressionsjämförelse mot senast sparade pass för samma övning och set
       */
      function checkProgression(exId, setIndex, currentWeightStr, currentRepsStr) {
        const prevSets = getLatestSavedSets(exId);
        if (!prevSets || prevSets.length === 0) {
          return { weightUp: false, repsUp: false };
        }
        const ref = prevSets[setIndex] || prevSets[prevSets.length - 1];
        const prevW = parseWeightNumber(ref.weight);
        const currW = parseWeightNumber(currentWeightStr);
        const prevR = parseRepsNumber(ref.reps);
        const currR = parseRepsNumber(currentRepsStr);

        return {
          weightUp: !Number.isNaN(prevW) && !Number.isNaN(currW) && currW > prevW,
          repsUp: !Number.isNaN(prevR) && !Number.isNaN(currR) && currR > prevR
        };
      }

      /**
       * Uppdatera toppens progressbar och historikräknare
       */
      function refreshHeaderProgress() {
        let total = 0;
        let completed = 0;

        getSessionExercises().forEach(function (ex) {
          const st = draftState.exercises[ex.id];
          if (!st || !st.included) return;
          total += st.sets.length;
          st.sets.forEach(function (s) {
            if (s.done) completed += 1;
          });
        });

        const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
        document.getElementById('progress-sets-text').textContent = completed + ' / ' + total + ' set klara';
        document.getElementById('progress-pct-text').textContent = pct + '%';
        document.getElementById('progress-bar-fill').style.transform = 'scaleX(' + (pct / 100) + ')';

        const pill = document.getElementById('history-count-pill');
        if (historyList.length > 0) {
          pill.textContent = String(historyList.length);
          pill.classList.remove('hidden');
        } else {
          pill.classList.add('hidden');
        }
      }

      /**
       * Bygg HTML för ett aktivt övningskort
       */
      function renderRoutineEditControls(ex) {
        const routine = getActiveRoutine();
        if (!routine) return '';
        const groupIds = routine.exerciseIds.filter(function (id) {
          const item = ROUTINE.find(function (candidate) { return candidate.id === id; });
          return item && !!item.optional === !!ex.optional;
        });
        const position = groupIds.indexOf(ex.id);
        const name = ex.name;
        return (
          '<div class="routine-edit-controls">' +
            '<button type="button" class="routine-action-btn" data-action="move-routine-exercise" data-ex="' + escapeHtml(ex.id) + '" data-direction="-1" ' +
              'aria-label="Flytta upp ' + escapeHtml(name) + '"' + (position <= 0 ? ' disabled' : '') + '>Flytta upp</button>' +
            '<button type="button" class="routine-action-btn" data-action="move-routine-exercise" data-ex="' + escapeHtml(ex.id) + '" data-direction="1" ' +
              'aria-label="Flytta ned ' + escapeHtml(name) + '"' + (position < 0 || position >= groupIds.length - 1 ? ' disabled' : '') + '>Flytta ned</button>' +
            '<button type="button" class="routine-action-btn" data-action="toggle-routine-optional" data-ex="' + escapeHtml(ex.id) + '" ' +
              'aria-label="' + (ex.optional ? 'Gör ordinarie ' : 'Gör valfri ') + escapeHtml(name) + '">' +
              (ex.optional ? 'Gör ordinarie' : 'Gör valfri') +
            '</button>' +
            '<button type="button" class="routine-action-btn danger" data-action="remove-routine-exercise" data-ex="' + escapeHtml(ex.id) + '" ' +
              'aria-label="Ta bort ur upplägget ' + escapeHtml(name) + '">Ta bort ur upplägget</button>' +
          '</div>'
        );
      }

      function renderTimedSetButton(ex, setObj, idx) {
        const attrs = 'data-ex="' + escapeHtml(ex.id) + '" data-idx="' + idx + '"';
        if (setObj.timerStartedAt) {
          const rem = TimedSet.remainingSeconds(setObj.timerStartedAt, setObj.timerDuration, Date.now());
          return (
            '<button type="button" class="timer-btn running" data-action="stop-set-timer" ' + attrs +
              ' aria-label="Stoppa tidtagningen för set ' + (idx + 1) + '">' +
              '<span class="set-countdown" ' + attrs + '>' + TimedSet.formatSetTime(rem) + '</span><span aria-hidden="true">■</span>' +
            '</button>'
          );
        }
        return (
          '<button type="button" class="timer-btn" data-action="start-set-timer" ' + attrs +
            ' aria-label="Starta set ' + (idx + 1) + '">▶ Start</button>'
        );
      }

      // Slutför eller ångra ett set; delas av manuell bockning och avslutad nedräkning
      function setSetDone(ex, idx, done, auto) {
        const exId = ex.id;
        const st = draftState.exercises[exId];
        if (!st || !st.sets[idx]) return;
        ensureSessionTimerStarted();
        const set = st.sets[idx];
        set.done = done;
        delete set.timerStartedAt;
        delete set.timerDuration;
        if (set.weight !== '') set.weight = formatDisplayWeight(set.weight);
        saveDraft();
        renderWorkoutPanel();

        const updatedSetButton = Array.from(document.querySelectorAll('#panel-workout button[data-action="toggle-done"]'))
          .find(function (candidate) {
            return candidate.getAttribute('data-ex') === exId && Number(candidate.getAttribute('data-idx')) === idx;
          });
        if (updatedSetButton && !auto) updatedSetButton.focus({ preventScroll: true });

        if (done) {
          triggerHaptic(18);
          // Vila mellan övningar startar aldrig automatiskt – bara mellan set i samma övning
          if (st.sets.every(function (s) { return s.done; })) {
            stopRestTimer();
            showToast('Övningen är klar. Starta nästa när du är redo.');
          } else {
            startRestTimer(ex.restSeconds, ex.name);
          }
        }
      }

      let setTimerIntervalId = null;

      function tickSetTimers() {
        const now = Date.now();
        let anyRunning = false;
        getSessionExercises().forEach(function (ex) {
          const st = draftState.exercises[ex.id];
          if (!st) return;
          st.sets.forEach(function (set, idx) {
            if (!set.timerStartedAt || set.done) return;
            const rem = TimedSet.remainingSeconds(set.timerStartedAt, set.timerDuration, now);
            if (rem <= 0) {
              playCompletionChime();
              triggerHaptic([120, 80, 120]);
              setSetDone(ex, idx, true, true);
              return;
            }
            anyRunning = true;
            document.querySelectorAll('.set-countdown').forEach(function (el) {
              if (el.getAttribute('data-ex') === ex.id && Number(el.getAttribute('data-idx')) === idx) {
                el.textContent = TimedSet.formatSetTime(rem);
              }
            });
          });
        });
        if (!anyRunning) stopSetTimerTicker();
      }

      function stopSetTimerTicker() {
        if (setTimerIntervalId !== null) {
          window.clearInterval(setTimerIntervalId);
          setTimerIntervalId = null;
        }
      }

      function syncSetTimerTicker() {
        const running = getSessionExercises().some(function (ex) {
          const st = draftState.exercises[ex.id];
          return !!st && st.sets.some(function (set) { return set.timerStartedAt && !set.done; });
        });
        if (!running) {
          stopSetTimerTicker();
          return;
        }
        if (setTimerIntervalId === null) {
          setTimerIntervalId = window.setInterval(tickSetTimers, 500);
        }
        // Sluttid kan ha passerats medan appen var stängd eller i bakgrunden
        window.setTimeout(tickSetTimers, 0);
      }

      function renderSessionMoveControls(ex, list) {
        const groupIds = list.filter(function (item) { return !!item.optional === !!ex.optional; })
          .map(function (item) { return item.id; });
        const position = groupIds.indexOf(ex.id);
        return (
          '<div class="routine-edit-controls">' +
            '<button type="button" class="routine-action-btn" data-action="move-session-exercise" data-ex="' + escapeHtml(ex.id) + '" data-direction="-1" ' +
              'aria-label="Flytta upp ' + escapeHtml(ex.name) + ' i dagens pass" title="Flytta upp"' + (position <= 0 ? ' disabled' : '') + '>↑</button>' +
            '<button type="button" class="routine-action-btn" data-action="move-session-exercise" data-ex="' + escapeHtml(ex.id) + '" data-direction="1" ' +
              'aria-label="Flytta ned ' + escapeHtml(ex.name) + ' i dagens pass" title="Flytta ned"' + (position < 0 || position >= groupIds.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '</div>'
        );
      }

      function renderExerciseCard(ex, list) {
        const st = draftState.exercises[ex.id];
        const timed = ex.timed === true;
        const repUnit = timed ? 's' : 'reps';
        const prevSets = getLatestSavedSets(ex.id);
        const hasPrev = !!(prevSets && prevSets.length > 0);
        const tipsOpen = !!expandedTips[ex.id];
        const allSetsDone = st.sets.length > 0 && st.sets.every(function (s) { return s.done; });

        let prevLineHtml = '';
        if (hasPrev) {
          const parts = prevSets.map(function (s) {
            const wDisp = formatDisplayWeight(s.weight);
            const wLabel = wDisp === '' ? '– kg' : (parseWeightNumber(wDisp) === 0 ? '0 kg' : wDisp + ' kg');
            const rLabel = s.reps !== '' ? String(s.reps) + (timed ? ' s' : '') : '–';
            return escapeHtml(wLabel + ' × ' + rLabel);
          });
          prevLineHtml =
            '<div class="prev-summary">' +
              '<strong>Förra:</strong>' +
              '<span>' + parts.join(' &middot; ') + '</span>' +
            '</div>';
        }

        const rowsHtml = st.sets.map(function (setObj, idx) {
          const prog = checkProgression(ex.id, idx, setObj.weight, setObj.reps);
          const wInputCls = prog.weightUp ? 'is-progressed' : (setObj.done ? 'is-done' : '');
          const rInputCls = prog.repsUp ? 'is-progressed' : (setObj.done ? 'is-done' : '');

          return (
            '<div class="set-row">' +
              '<span class="set-index">' + (idx + 1) + '</span>' +
              '<div class="field-box">' +
                '<input type="text" inputmode="decimal" autocomplete="off" ' +
                  'class="set-input ' + wInputCls + '" ' +
                  'data-action="edit-weight" data-ex="' + escapeHtml(ex.id) + '" data-idx="' + idx + '" ' +
                  'value="' + escapeHtml(setObj.weight) + '" ' +
                  'placeholder="' + (isBodyweightExercise(ex) ? '0' : 'kg') + '" ' +
                  'aria-label="Vikt i kg för set ' + (idx + 1) + '" />' +
                '<span class="field-suffix ' + (prog.weightUp ? 'progressed' : '') + '">' +
                  (prog.weightUp ? '↑' : 'kg') +
                '</span>' +
              '</div>' +
              '<div class="field-box">' +
                '<input type="text" inputmode="numeric" autocomplete="off" ' +
                  'class="set-input ' + rInputCls + '" ' +
                  'data-action="edit-reps" data-ex="' + escapeHtml(ex.id) + '" data-idx="' + idx + '" ' +
                  'value="' + escapeHtml(setObj.reps) + '" ' +
                  'placeholder="' + escapeHtml(ex.defaultReps) + '" ' +
                  'aria-label="' + (timed ? 'Sekunder' : 'Repetitioner') + ' för set ' + (idx + 1) + '"' + (setObj.timerStartedAt ? ' disabled' : '') + ' />' +
                '<span class="field-suffix ' + (prog.repsUp ? 'progressed' : '') + '">' +
                  (prog.repsUp ? '↑' : repUnit) +
                '</span>' +
              '</div>' +
              (timed && !setObj.done
                ? renderTimedSetButton(ex, setObj, idx)
                : '<button type="button" class="done-btn ' + (setObj.done ? 'checked' : '') + '" ' +
                'data-action="toggle-done" data-ex="' + escapeHtml(ex.id) + '" data-idx="' + idx + '" ' +
                'aria-label="Set ' + (idx + 1) + '" aria-pressed="' + (setObj.done ? 'true' : 'false') + '">' +
                '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
                  '<polyline points="20 6 9 17 4 12"></polyline>' +
                '</svg>' +
              '</button>') +
            '</div>'
          );
        }).join('');

        const notStarted = !st.started;
        return (
          '<article class="exercise-card ' + (allSetsDone ? 'completed' : '') + (notStarted ? ' not-started' : '') + '">' +
            '<div class="card-top">' +
              '<div class="card-heading-group">' +
                '<span class="ex-num">' + ex.order + '</span>' +
                '<div>' +
                  '<button type="button" class="exercise-title-btn" data-action="exercise-info" data-ex="' + escapeHtml(ex.id) + '">' + escapeHtml(ex.name) + '</button>' +
                  '<div class="badge-list">' +
                    '<span class="badge ' + escapeHtml(ex.badgeStyle) + '">' +
                      (ex.priority ? '★ ' : '') + escapeHtml(ex.focus) +
                    '</span>' +
                    (st.prefilled && hasPrev
                      ? '<span class="badge badge-prefill">Förifylld från förra passet</span>'
                      : '') +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="card-action-row">' +
                '<button type="button" class="exercise-info-btn" data-action="exercise-info" data-ex="' + escapeHtml(ex.id) + '">Info</button>' +
                (ex.optional && !routineEditMode
                  ? '<button type="button" class="opt-toggle-btn" data-action="toggle-optional" data-ex="' + escapeHtml(ex.id) + '">Dölj</button>'
                  : '') +
                renderSessionMoveControls(ex, list) +
              '</div>' +
            '</div>' +

            '<div class="card-meta-bar">' +
              '<div class="meta-specs">' +
                '<span>Mål: <strong>' + escapeHtml(ex.goal) + '</strong></span>' +
                '<span>•</span>' +
                '<span class="rest-setting">' +
                  '<span>Vila:</span>' +
                  '<button type="button" class="rest-adjust-btn" data-action="adjust-rest" data-ex="' + escapeHtml(ex.id) + '" data-delta="-15" aria-label="Minska standardvilan för ' + escapeHtml(ex.name) + ' med 15 sekunder" title="Minska standardvilan med 15 sekunder"' + (ex.restSeconds <= 0 ? ' disabled' : '') + '>-15s</button>' +
                  '<strong>' + escapeHtml(formatRestHuman(ex.restSeconds)) + '</strong>' +
                  '<button type="button" class="rest-adjust-btn" data-action="adjust-rest" data-ex="' + escapeHtml(ex.id) + '" data-delta="15" aria-label="Öka standardvilan för ' + escapeHtml(ex.name) + ' med 15 sekunder" title="Öka standardvilan med 15 sekunder"' + (ex.restSeconds >= 3600 ? ' disabled' : '') + '>+15s</button>' +
                '</span>' +
              '</div>' +
              '<button type="button" class="tips-toggle-btn" data-action="toggle-tips" data-ex="' + escapeHtml(ex.id) + '">' +
                '<span>Tips</span>' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" style="transform:rotate(' + (tipsOpen ? '180deg' : '0deg') + ');transition:transform 0.15s ease;">' +
                  '<polyline points="6 9 12 15 18 9"></polyline>' +
                '</svg>' +
              '</button>' +
            '</div>' +

            (tipsOpen ? '<div class="tips-panel">' + escapeHtml(ex.tips) + '</div>' : '') +
            (notStarted
              ? '<p class="sets-table-placeholder">' + st.sets.length + ' set planerade. Starta övningen när du är redo – ingen vilotimer går automatiskt mellan övningar.</p>' +
                '<button type="button" class="start-exercise-btn" data-action="start-exercise" data-ex="' + escapeHtml(ex.id) + '">Starta övning</button>'
              : prevLineHtml +
            '<div class="sets-table">' +
              '<div class="sets-head">' +
                '<span>Set</span>' +
                '<span>Vikt</span>' +
                '<span>Reps</span>' +
                '<span>Klar</span>' +
              '</div>' +
              rowsHtml +
              '<div class="set-controls-row">' +
                '<button type="button" class="set-ctrl-btn" data-action="remove-set" data-ex="' + escapeHtml(ex.id) + '" ' +
                  (st.sets.length <= 1 ? 'disabled' : '') + '>- Set</button>' +
                '<button type="button" class="set-ctrl-btn" data-action="add-set" data-ex="' + escapeHtml(ex.id) + '">+ Set</button>' +
              '</div>' +
            '</div>') +
          '</article>'
        );
      }

      function renderRoutinePreview() {
        const container = document.getElementById('routine-preview-container');
        if (ROUTINE.length === 0) {
          container.innerHTML = '<div class="optional-inactive-card">Upplägget är tomt. Tryck Redigera och lägg till övningar från Övningsbanken.</div>';
          return;
        }
        container.innerHTML = ROUTINE.map(function (ex) {
          const restControls = routineEditMode
            ? '<span class="rest-setting">' +
                '<button type="button" class="rest-adjust-btn" data-action="adjust-rest" data-ex="' + escapeHtml(ex.id) + '" data-delta="-15" aria-label="Minska standardvilan för ' + escapeHtml(ex.name) + ' med 15 sekunder"' + (ex.restSeconds <= 0 ? ' disabled' : '') + '>-15s</button>' +
                '<strong>' + escapeHtml(formatRestHuman(ex.restSeconds)) + '</strong>' +
                '<button type="button" class="rest-adjust-btn" data-action="adjust-rest" data-ex="' + escapeHtml(ex.id) + '" data-delta="15" aria-label="Öka standardvilan för ' + escapeHtml(ex.name) + ' med 15 sekunder"' + (ex.restSeconds >= 3600 ? ' disabled' : '') + '>+15s</button>' +
              '</span>'
            : '<span>Vila ' + escapeHtml(formatRestHuman(ex.restSeconds)) + '</span>';
          return (
            '<div class="preview-item">' +
              '<div class="preview-item-top">' +
                '<span class="ex-num">' + ex.order + '</span>' +
                '<button type="button" class="exercise-title-btn" data-action="exercise-info" data-ex="' + escapeHtml(ex.id) + '">' + escapeHtml(ex.name) + '</button>' +
              '</div>' +
              '<div class="preview-item-meta">' +
                '<span class="badge ' + escapeHtml(ex.badgeStyle) + '">' + (ex.priority ? '★ ' : '') + escapeHtml(ex.focus) + '</span>' +
                (ex.optional ? '<span class="badge badge-amber">Valfri</span>' : '') +
                '<span>Mål: ' + escapeHtml(ex.goal) + '</span>' +
                restControls +
              '</div>' +
              (routineEditMode ? renderRoutineEditControls(ex) : '') +
            '</div>'
          );
        }).join('');
      }

      function renderWorkoutPanel() {
        const active = draftState.active === true;
        document.getElementById('home-view').classList.toggle('hidden', active);
        document.getElementById('session-view').classList.toggle('hidden', !active);
        document.querySelector('.progress-row').classList.toggle('hidden', !active);
        document.querySelector('.progress-bar-bg').classList.toggle('hidden', !active);

        if (!active) {
          document.getElementById('routine-edit-tools').classList.toggle('hidden', !routineEditMode);
          const editButton = document.getElementById('btn-edit-routine');
          editButton.textContent = routineEditMode ? 'Klar' : 'Redigera';
          editButton.setAttribute('aria-pressed', routineEditMode ? 'true' : 'false');
          document.getElementById('btn-start-workout').disabled = ROUTINE.length === 0;
          renderRoutinePreview();
          refreshHeaderProgress();
          updateElapsedSessionClock();
          return;
        }

        const coreContainer = document.getElementById('core-exercises-container');
        const optContainer = document.getElementById('optional-exercises-container');
        const sessionList = getSessionExercises();

        if (sessionList.length === 0) {
          coreContainer.innerHTML = '<div class="optional-inactive-card">Passet är tomt. Lägg till en övning för idag.</div>';
          optContainer.innerHTML = '';
          refreshHeaderProgress();
          updateElapsedSessionClock();
          return;
        }

        coreContainer.innerHTML = sessionList
          .filter(function (ex) { return !ex.optional; })
          .map(function (ex) { return renderExerciseCard(ex, sessionList); })
          .join('');

        optContainer.innerHTML = sessionList
          .filter(function (ex) { return ex.optional; })
          .map(function (ex) {
            const st = draftState.exercises[ex.id];
            if (st && st.included) {
              return renderExerciseCard(ex, sessionList);
            }
            return (
              '<div class="optional-inactive-card">' +
                '<div style="min-width:0;">' +
                  '<button type="button" class="exercise-title-btn" data-action="exercise-info" data-ex="' + escapeHtml(ex.id) + '" style="font-size:0.95rem;">' +
                    ex.order + '. ' + escapeHtml(ex.name) +
                  '</button>' +
                  '<div class="badge-list" style="margin-top:6px;">' +
                    '<span class="badge ' + escapeHtml(ex.badgeStyle) + '">' + escapeHtml(ex.focus) + '</span>' +
                    '<span style="font-size:0.76rem;color:var(--text-secondary);align-self:center;">Mål: ' + escapeHtml(ex.goal) + '</span>' +
                  '</div>' +
                '</div>' +
                '<div class="optional-card-actions">' +
                  '<button type="button" class="exercise-info-btn" data-action="exercise-info" data-ex="' + escapeHtml(ex.id) + '">Info</button>' +
                  '<button type="button" class="opt-toggle-btn include" data-action="toggle-optional" data-ex="' + escapeHtml(ex.id) + '">' +
                    '+ Lägg till' +
                  '</button>' +
                '</div>' +
              '</div>'
            );
          })
          .join('');

        refreshHeaderProgress();
        updateElapsedSessionClock();
        syncSetTimerTicker();
      }

      /**
       * Event-delegering för träningsvyn (snabb 120Hz respons utan onödiga omladdningar vid inmatning)
       */
      document.getElementById('panel-workout').addEventListener('input', function (e) {
        const target = e.target;
        if (!target || target.tagName !== 'INPUT') return;
        const action = target.getAttribute('data-action');
        const exId = target.getAttribute('data-ex');
        const idx = Number(target.getAttribute('data-idx'));
        if (!exId || Number.isNaN(idx)) return;

        const st = draftState.exercises[exId];
        if (!st || !st.sets[idx]) return;

        ensureSessionTimerStarted();

        if (action === 'edit-weight') {
          // Tillåt siffror, komma, punkt och minus
          const sanitized = target.value.replace(/[^0-9.,-]/g, '');
          if (sanitized !== target.value) target.value = sanitized;
          st.sets[idx].weight = sanitized;
        } else if (action === 'edit-reps') {
          const sanitizedReps = target.value.replace(/[^0-9]/g, '');
          if (sanitizedReps !== target.value) target.value = sanitizedReps;
          st.sets[idx].reps = sanitizedReps;
        } else {
          return;
        }

        saveDraft();

        // Uppdatera progressionspil live utan att tappa markörfokus
        const prog = checkProgression(exId, idx, st.sets[idx].weight, st.sets[idx].reps);
        const isWeight = action === 'edit-weight';
        const isUp = isWeight ? prog.weightUp : prog.repsUp;
        target.classList.toggle('is-progressed', isUp);
        if (!isUp) {
          target.classList.toggle('is-done', st.sets[idx].done);
        }
        const suffix = target.nextElementSibling;
        if (suffix) {
          suffix.classList.toggle('progressed', isUp);
          const editedEx = getSessionExercises().find(function (item) { return item.id === exId; });
          suffix.textContent = isUp ? '↑' : (isWeight ? 'kg' : (editedEx && editedEx.timed ? 's' : 'reps'));
        }
      });

      document.getElementById('panel-workout').addEventListener('click', function (e) {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;

        const action = btn.getAttribute('data-action');
        const exId = btn.getAttribute('data-ex');
        const sessionList = getSessionExercises();
        const ex = sessionList.find(function (item) { return item.id === exId; });
        if (!ex) return;
        const st = draftState.exercises[exId];

        if (action === 'adjust-rest') {
          const deltaSeconds = Number(btn.getAttribute('data-delta'));
          const nextRestSeconds = SessionPlan.clampRest(ex.restSeconds, deltaSeconds);
          if (nextRestSeconds === null || nextRestSeconds === ex.restSeconds) return;
          if (draftState.active) {
            // Vilotid under passet gäller bara det här passet
            draftState.restOverrides[ex.id] = nextRestSeconds;
            saveDraft();
            renderWorkoutPanel();
            return;
          }
          const activeRoutine = getActiveRoutine();
          if (!activeRoutine) return;
          activeRoutine.overrides = activeRoutine.overrides || {};
          const existingOverride = activeRoutine.overrides[ex.id];
          activeRoutine.overrides[ex.id] = Object.assign(
            {},
            existingOverride && typeof existingOverride === 'object' ? existingOverride : {},
            { restSeconds: nextRestSeconds }
          );
          saveRoutines();
          refreshRoutine();
          renderWorkoutPanel();
        } else if (action === 'toggle-done') {
          const idx = Number(btn.getAttribute('data-idx'));
          if (Number.isNaN(idx) || !st.sets[idx]) return;
          setSetDone(ex, idx, !st.sets[idx].done);
        } else if (action === 'start-set-timer') {
          const idx = Number(btn.getAttribute('data-idx'));
          if (Number.isNaN(idx) || !st.sets[idx] || !ex.timed) return;
          ensureSessionTimerStarted();
          st.started = true;
          stopRestTimer();
          // Bara en nedräkning åt gången
          st.sets.forEach(function (set) { delete set.timerStartedAt; delete set.timerDuration; });
          Object.keys(draftState.exercises).forEach(function (otherId) {
            draftState.exercises[otherId].sets.forEach(function (set) { delete set.timerStartedAt; delete set.timerDuration; });
          });
          const seconds = TimedSet.sanitizeSeconds(st.sets[idx].reps, TimedSet.sanitizeSeconds(ex.defaultReps));
          st.sets[idx].reps = String(seconds);
          st.sets[idx].timerStartedAt = Date.now();
          st.sets[idx].timerDuration = seconds;
          unlockAudio();
          triggerHaptic(18);
          saveDraft();
          renderWorkoutPanel();
        } else if (action === 'stop-set-timer') {
          const idx = Number(btn.getAttribute('data-idx'));
          if (Number.isNaN(idx) || !st.sets[idx]) return;
          const stoppedSet = st.sets[idx];
          const elapsed = stoppedSet.timerStartedAt
            ? Math.min(stoppedSet.timerDuration || 0, Math.floor((Date.now() - stoppedSet.timerStartedAt) / 1000))
            : 0;
          delete stoppedSet.timerStartedAt;
          delete stoppedSet.timerDuration;
          saveDraft();
          renderWorkoutPanel();
          if (elapsed >= 1) {
            openConfirmModal(
              'Spara avbrutet set?',
              'Du stoppade efter ' + elapsed + ' sekunder. Vill du markera setet som klart med den tiden?',
              'Spara ' + elapsed + ' s',
              function () {
                const current = draftState.exercises[ex.id];
                if (!current || !current.sets[idx]) return;
                current.sets[idx].reps = String(elapsed);
                setSetDone(ex, idx, true);
              }
            );
          }
        } else if (action === 'start-exercise') {
          ensureSessionTimerStarted();
          stopRestTimer();
          st.started = true;
          saveDraft();
          renderWorkoutPanel();
          triggerHaptic(18);
        } else if (action === 'move-session-exercise') {
          const groupIds = sessionList.filter(function (item) { return !!item.optional === !!ex.optional; })
            .map(function (item) { return item.id; });
          const direction = Number(btn.getAttribute('data-direction'));
          const nextOrder = SessionPlan.moveInGroup(sessionList.map(function (item) { return item.id; }), groupIds, exId, direction);
          if (!nextOrder) return;
          draftState.order = nextOrder;
          saveDraft();
          renderWorkoutPanel();
          window.requestAnimationFrame(function () {
            const target = Array.from(document.querySelectorAll('#panel-workout button[data-action="move-session-exercise"]'))
              .find(function (candidate) { return candidate.getAttribute('data-ex') === exId && candidate.getAttribute('data-direction') === String(direction); });
            if (target && !target.disabled) target.focus({ preventScroll: true });
          });
        } else if (action === 'add-set') {
          const lastSet = st.sets[st.sets.length - 1];
          st.sets.push({
            weight: lastSet ? lastSet.weight : '',
            reps: lastSet && lastSet.reps !== '' ? lastSet.reps : ex.defaultReps,
            done: false
          });
          saveDraft();
          renderWorkoutPanel();
        } else if (action === 'remove-set') {
          if (st.sets.length <= 1) return;
          st.sets.pop();
          saveDraft();
          renderWorkoutPanel();
        } else if (action === 'toggle-tips') {
          expandedTips[exId] = !expandedTips[exId];
          renderWorkoutPanel();
        } else if (action === 'exercise-info') {
          openExerciseDetail(ex, false);
        } else if (action === 'move-routine-exercise') {
          const activeRoutine = getActiveRoutine();
          if (!activeRoutine) return;
          const groupIds = activeRoutine.exerciseIds.filter(function (id) {
            const item = ROUTINE.find(function (candidate) { return candidate.id === id; });
            return item && !!item.optional === !!ex.optional;
          });
          const position = groupIds.indexOf(exId);
          const direction = Number(btn.getAttribute('data-direction'));
          const neighbor = groupIds[position + direction];
          if (!neighbor || position < 0) return;
          const ids = activeRoutine.exerciseIds;
          const from = ids.indexOf(exId);
          const to = ids.indexOf(neighbor);
          if (from < 0 || to < 0) return;
          ids.splice(from, 1);
          ids.splice(to, 0, exId);
          saveRoutines();
          refreshRoutine();
          saveDraft();
          renderWorkoutPanel();
          window.requestAnimationFrame(function () {
            const target = Array.from(document.querySelectorAll('#panel-workout button[data-action="move-routine-exercise"]'))
              .find(function (candidate) { return candidate.getAttribute('data-ex') === exId && candidate.getAttribute('data-direction') === String(direction); });
            if (target && !target.disabled) target.focus({ preventScroll: true });
            else {
              const fallback = document.querySelector('#panel-workout button[data-action="toggle-routine-optional"][data-ex="' + CSS.escape(exId) + '"]');
              if (fallback) fallback.focus({ preventScroll: true });
            }
          });
        } else if (action === 'toggle-routine-optional') {
          const activeRoutine = getActiveRoutine();
          if (!activeRoutine) return;
          activeRoutine.overrides = activeRoutine.overrides || {};
          const existing = activeRoutine.overrides[exId] && typeof activeRoutine.overrides[exId] === 'object'
            ? activeRoutine.overrides[exId]
            : {};
          const becomeOptional = !ex.optional;
          const checked = draftState.exercises[exId] && draftState.exercises[exId].sets
            ? draftState.exercises[exId].sets.some(function (set) { return set.done; })
            : false;
          activeRoutine.overrides[exId] = Object.assign({}, existing, {
            optional: becomeOptional,
            included: becomeOptional ? checked : true
          });
          if (draftState.exercises[exId]) {
            draftState.exercises[exId].included = becomeOptional ? checked : true;
          }
          saveRoutines();
          saveDraft();
          refreshRoutine();
          renderWorkoutPanel();
          window.requestAnimationFrame(function () {
            const target = document.querySelector('#panel-workout button[data-action="toggle-routine-optional"][data-ex="' + CSS.escape(exId) + '"]');
            if (target) target.focus({ preventScroll: true });
          });
        } else if (action === 'remove-routine-exercise') {
          const activeRoutine = getActiveRoutine();
          if (!activeRoutine) return;
          const checked = draftState.exercises[exId] && draftState.exercises[exId].sets
            ? draftState.exercises[exId].sets.some(function (set) { return set.done; })
            : false;
          const removeExercise = function () {
            activeRoutine.exerciseIds = activeRoutine.exerciseIds.filter(function (id) { return id !== exId; });
            if (activeRoutine.overrides) delete activeRoutine.overrides[exId];
            if (activeRoutine.draft && activeRoutine.draft.exercises) delete activeRoutine.draft.exercises[exId];
            if (draftState.exercises) delete draftState.exercises[exId];
            saveRoutines();
            saveDraft();
            refreshRoutine();
            renderWorkoutPanel();
            const fallback = document.getElementById('btn-edit-routine');
            if (fallback) fallback.focus({ preventScroll: true });
          };
          if (checked) {
            openConfirmModal('Ta bort övningen ur upplägget?', '"' + ex.name + '" har avbockade set i dagens pass. Övningen tas bara bort från detta upplägg.', 'Ta bort ur upplägget', removeExercise);
          } else {
            removeExercise();
          }
        } else if (action === 'toggle-optional') {
          st.included = !st.included;
          saveDraft();
          renderWorkoutPanel();
        }
      });

      /**
       * Slutför & spara pass -> Förifyller automatiskt nästa pass
       */
      document.getElementById('btn-finish-workout').addEventListener('click', function () {
        const savedExercises = [];
        let completedSetCount = 0;
        let totalVolumeKg = 0;

        getSessionExercises().forEach(function (ex) {
          const st = draftState.exercises[ex.id];
          if (!st || !st.included) return;

          const doneSets = st.sets.filter(function (s) { return s.done; });
          if (doneSets.length === 0) return;

          const normalizedSets = doneSets.map(function (s) {
            const wNum = parseWeightNumber(s.weight);
            const rNum = parseRepsNumber(s.reps);
            const normalizedWeight = normalizeSavedWeight(s.weight, ex);
            const cleanW = parseWeightNumber(normalizedWeight);
            const cleanR = Number.isNaN(rNum) ? 0 : rNum;

            if (!ex.timed && !Number.isNaN(cleanW) && cleanW > 0 && cleanR > 0) {
              totalVolumeKg += cleanW * cleanR;
            }
            completedSetCount += 1;

            return {
              weight: normalizedWeight,
              reps: cleanR > 0 ? String(cleanR) : String(s.reps || '')
            };
          });

          savedExercises.push(Object.assign({
            id: ex.id,
            name: ex.name,
            focus: ex.focus,
            goal: ex.goal,
            restSeconds: ex.restSeconds,
            sets: normalizedSets
          }, ex.timed ? { timed: true } : {},
          draftState.extraExercises.some(function (extra) { return extra.id === ex.id; }) ? { sessionOnly: true } : {}));
        });

        if (completedSetCount === 0) {
          showToast('Bocka av minst ett set innan du sparar passet.');
          return;
        }

        const nowMs = Date.now();
        const dt = format24hDateAndTime(nowMs);
        const durationSec = draftState.sessionStartedAt
          ? Math.max(0, Math.floor((nowMs - draftState.sessionStartedAt) / 1000))
          : 0;

        const activeRoutineForRecord = getActiveRoutine();
        const record = {
          id: 'w_' + nowMs,
          timestamp: nowMs,
          dateStr: dt.dateStr,
          timeStr: dt.timeStr,
          routineName: activeRoutineForRecord && activeRoutineForRecord.name ? String(activeRoutineForRecord.name).slice(0, 80) : '',
          durationSec: durationSec,
          totalSets: completedSetCount,
          totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
          exercises: savedExercises
        };

        historyList.unshift(record);
        saveHistory();

        // Bygg nytt förifyllt utkast baserat på passet som nyss sparades
        draftState = buildFreshDraft(true);
        saveDraft();
        stopRestTimer();
        triggerHaptic([40, 50, 40]);
        renderWorkoutPanel();
        renderHistoryPanel();
        switchActiveTab('history');
        showToast('Passet sparat! Nästa pass är nu förifyllt.');
      });

      /**
       * Nollställ dagens rutor (med inline-modal, utan att röra historiken)
       */
      document.getElementById('btn-reset-today').addEventListener('click', function () {
        openConfirmModal(
          'Avsluta passet utan att spara?',
          'Dagens bockrutor och ändringar i passet förloras. Ditt upplägg och din sparade historik ligger kvar.',
          'Avsluta utan att spara',
          function () {
            draftState = buildFreshDraft(historyList.length > 0);
            saveDraft();
            stopRestTimer();
            renderWorkoutPanel();
            showToast('Passet avslutades utan att sparas.');
          }
        );
      });

      document.getElementById('btn-start-workout').addEventListener('click', function () {
        if (ROUTINE.length === 0) return;
        routineEditMode = false;
        draftState = buildFreshDraft(true);
        draftState.active = true;
        draftState.sessionStartedAt = Date.now();
        saveDraft();
        startSessionClock();
        renderWorkoutPanel();
        window.scrollTo({ top: 0, behavior: 'auto' });
        triggerHaptic(18);
      });

      /**
       * Historikrendering + radering + JSON Export / Import
       */
      function renderHistoryPanel() {
        const container = document.getElementById('history-entries-container');

        if (historyList.length === 0) {
          container.innerHTML =
            '<div class="empty-state">' +
              '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
                '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>' +
                '<line x1="16" y1="2" x2="16" y2="6"></line>' +
                '<line x1="8" y1="2" x2="8" y2="6"></line>' +
                '<line x1="3" y1="10" x2="21" y2="10"></line>' +
              '</svg>' +
              '<h3>Inga sparade pass ännu</h3>' +
              '<p>Slutför ditt första pass under fliken Passet så sparas datum, tid (24h), volym och alla set här.</p>' +
            '</div>';
          return;
        }

        container.innerHTML = historyList.map(function (entry) {
          const isOpen = !!expandedHistory[entry.id];
          const volFormatted = Number(entry.totalVolumeKg || 0).toLocaleString('sv-SE');
          const durText = entry.durationSec ? ' • ' + formatElapsedMMSS(entry.durationSec) : '';

          let detailsHtml = '';
          if (isOpen && Array.isArray(entry.exercises)) {
            const exBlocks = entry.exercises.map(function (exItem) {
              const pills = (exItem.sets || []).map(function (s, idx) {
                const wValue = formatDisplayWeight(s.weight);
                const wText = wValue === '' ? '–' : wValue;
                const rText = s.reps ? s.reps + (exItem.timed ? ' s' : '') : '–';
                return (
                  '<span class="hist-pill">' +
                    'Set ' + (idx + 1) + ': <strong>' + escapeHtml(wText) + ' kg</strong> × ' + escapeHtml(rText) +
                  '</span>'
                );
              }).join('');

              return (
                '<div>' +
                  '<div class="hist-ex-title">' + escapeHtml(exItem.name) + '</div>' +
                  '<div class="hist-set-pills">' + pills + '</div>' +
                '</div>'
              );
            }).join('');

            detailsHtml =
              '<div class="history-body">' +
                exBlocks +
                '<button type="button" class="hist-delete-btn" data-hist-delete="' + escapeHtml(entry.id) + '">' +
                  'Radera pass' +
                '</button>' +
              '</div>';
          }

          return (
            '<article class="history-card">' +
              '<button type="button" class="history-head-btn" aria-expanded="' + (isOpen ? 'true' : 'false') + '" data-hist-toggle="' + escapeHtml(entry.id) + '">' +
                '<div>' +
                  '<div>' +
                    '<span class="history-date">' + escapeHtml(entry.dateStr) + '</span>' +
                    '<span class="history-clock">' + escapeHtml(entry.timeStr) + '</span>' +
                  '</div>' +
                  '<div class="history-sub">' +
                    '<span><strong>' + escapeHtml(entry.totalSets) + '</strong> set</span>' +
                    '<span>•</span>' +
                    '<span>' + escapeHtml(volFormatted) + ' kg volym' + escapeHtml(durText) + '</span>' +
                  '</div>' +
                '</div>' +
                '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2.2" style="flex-shrink:0;transform:rotate(' + (isOpen ? '180deg' : '0deg') + ');transition:transform 0.15s ease;">' +
                  '<polyline points="6 9 12 15 18 9"></polyline>' +
                '</svg>' +
              '</button>' +
              detailsHtml +
            '</article>'
          );
        }).join('');
      }

      document.getElementById('history-entries-container').addEventListener('click', function (e) {
        const toggleBtn = e.target.closest('button[data-hist-toggle]');
        if (toggleBtn) {
          const id = toggleBtn.getAttribute('data-hist-toggle');
          expandedHistory[id] = !expandedHistory[id];
          renderHistoryPanel();
          const sameToggle = Array.from(document.querySelectorAll('button[data-hist-toggle]'))
            .find(function (candidate) { return candidate.getAttribute('data-hist-toggle') === id; });
          if (sameToggle) sameToggle.focus({ preventScroll: true });
          return;
        }

        const delBtn = e.target.closest('button[data-hist-delete]');
        if (delBtn) {
          const delId = delBtn.getAttribute('data-hist-delete');
          openConfirmModal(
            'Radera sparat pass?',
            'Passet tas bort permanent från din historik på denna enhet.',
            'Radera',
            function () {
              historyList = historyList.filter(function (item) { return item.id !== delId; });
              saveHistory();
              renderHistoryPanel();
              refreshHeaderProgress();
              showToast('Passet har raderats.');
            }
          );
        }
      });

      // JSON-export
      document.getElementById('btn-export-json').addEventListener('click', function () {
        try {
          const dt = format24hDateAndTime(Date.now());
          const payload = {
            format: 'axel-dragpass-backup',
            schemaVersion: 2,
            app: 'axel-dragpass',
            version: 2,
            exportedAt: dt.dateStr + ' ' + dt.timeStr,
            data: {
              history: historyList,
              draft: draftState,
              customExercises: customExercises,
              routines: routines,
              activeRoutineId: activeRoutineId,
              preferences: {},
              unknownFields: importedUnknownFields
            },
            // Legacy fields kept for importers and publicerade äldre appversioner
            history: historyList,
            draft: draftState,
            customExercises: customExercises
          };
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'axel-dragpass-backup-' + dt.dateStr + '.json';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          showToast('Backup exporterad som JSON-fil.');
        } catch (err) {
          showToast('Kunde inte exportera backupfilen.');
        }
      });

      function resolveCsvMeta(item) {
        const id = String(item.id || '');
        const sessionExtras = (draftState && draftState.extraExercises) || [];
        const mappedId = Object.prototype.hasOwnProperty.call(PASS_B_ID_MAP, id) ? PASS_B_ID_MAP[id] : id;
        const def = BUILTIN_ROUTINE.concat(PRESET_EXERCISES, customExercises, sessionExtras).find(function (e) { return e.id === mappedId; }) || null;
        const bankId = (def && def.bankId) || (id.indexOf('session_') === 0 ? id.slice(8) : id);
        const bank = EXERCISE_BANK.find(function (b) { return b.id === bankId || b.id === id; }) || null;
        return {
          english: (bank && bank.english) || (def && def.english) || '',
          muscleGroup: (bank && bank.category) || '',
          timed: !!(def && def.timed) || undefined,
          bodyweight: isBodyweightExercise(def) || !!(bank && bank.bodyweight === true),
          goal: (def && def.goal) || (bank && bank.setsReps) || '',
          restSeconds: (def && def.restSeconds !== undefined ? def.restSeconds : bank && bank.restSeconds)
        };
      }

      function exportHistoryCsv(excelSv) {
        if (!historyList.length) {
          showToast('Ingen historik att exportera än.');
          return;
        }
        try {
          const dt = format24hDateAndTime(Date.now());
          const csv = HistoryCsv.buildHistoryCsv(historyList, {
            parseWeight: parseWeightNumber,
            parseReps: parseRepsNumber,
            resolveMeta: resolveCsvMeta,
            delimiter: excelSv ? ';' : ',',
            decimalComma: excelSv
          });
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'axel-dragpass-traningshistorik-' + (excelSv ? 'excel-' : '') + dt.dateStr + '.csv';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          showToast('Historik exporterad som CSV.');
        } catch (err) {
          showToast('Kunde inte exportera CSV-filen.');
        }
      }
      document.getElementById('btn-export-csv').addEventListener('click', function () { exportHistoryCsv(false); });
      document.getElementById('btn-export-csv-excel').addEventListener('click', function () { exportHistoryCsv(true); });

      // JSON-import
      const fileInput = document.getElementById('file-import-input');
      document.getElementById('btn-import-json').addEventListener('click', function () {
        backupImportTrigger = document.getElementById('btn-import-json');
        fileInput.value = '';
        fileInput.click();
      });

      fileInput.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = function (ev) {
          try {
            const parsed = JSON.parse(String(ev.target.result || ''));
            const parsedData = parsed && parsed.data && typeof parsed.data === 'object'
              ? parsed.data
              : parsed;
            const incomingHistory = Array.isArray(parsed)
              ? parsed
              : (parsedData && Array.isArray(parsedData.history)
                ? parsedData.history
                : (parsed && Array.isArray(parsed.history) ? parsed.history : null));

            if (!incomingHistory) {
              showToast('Ogiltig backupfil – ingen historik hittades.');
              return;
            }
            if (incomingHistory.length > 10000) {
              showToast('Backupen innehåller för många historikpass för att importera.');
              return;
            }

            const hasCustomExercises = !!(parsedData && Object.prototype.hasOwnProperty.call(parsedData, 'customExercises'));
            if (hasCustomExercises && !Array.isArray(parsedData.customExercises)) {
              showToast('Ogiltig backupfil – listan med egna övningar är felaktig.');
              return;
            }
            const incomingCustomExercises = parsedData && Array.isArray(parsedData.customExercises)
              ? sanitizeCustomExercises(parsedData.customExercises)
              : null;
            if (incomingCustomExercises && parsedData.customExercises.length > 50) {
              showToast('Backupen innehåller fler än 50 egna övningar.');
              return;
            }
            if (incomingCustomExercises && incomingCustomExercises.length !== parsedData.customExercises.length) {
              showToast('Ogiltig backupfil – kontrollera att alla egna övningar har namn och muskelgrupp.');
              return;
            }
            const hasRoutines = !!(parsedData && Object.prototype.hasOwnProperty.call(parsedData, 'routines'));
            if (hasRoutines && !Array.isArray(parsedData.routines)) {
              showToast('Ogiltig backupfil – listan med träningsupplägg är felaktig.');
              return;
            }
            const incomingRoutines = parsedData && Array.isArray(parsedData.routines)
              ? sanitizeRoutines(parsedData.routines)
              : null;
            if (hasRoutines && (!incomingRoutines || incomingRoutines.length !== parsedData.routines.length || parsedData.routines.length > 100)) {
              showToast('Ogiltig backupfil – inga giltiga träningsupplägg hittades.');
              return;
            }

            const validEntries = incomingHistory
              .filter(function (item) {
                return item && typeof item === 'object' && Array.isArray(item.exercises);
              })
              .map(function (item, idx) {
                const importedTimestamp = Number(item.timestamp);
                const ts = Number.isFinite(importedTimestamp) && importedTimestamp > 0
                  ? importedTimestamp
                  : Date.now() - idx * 1000;
                const dt = format24hDateAndTime(ts);
                return {
                  id: String(item.id || ('imp_' + ts + '_' + idx)),
                  ...(typeof item.routineName === 'string' && item.routineName ? { routineName: item.routineName.slice(0, 80) } : {}),
                  timestamp: ts,
                  dateStr: String(item.dateStr || dt.dateStr),
                  timeStr: dt.timeStr,
                  durationSec: Number.isFinite(Number(item.durationSec)) ? Math.max(0, Number(item.durationSec)) : 0,
                  totalSets: Number.isFinite(Number(item.totalSets)) ? Math.max(0, Number(item.totalSets)) : 0,
                  totalVolumeKg: Number.isFinite(Number(item.totalVolumeKg)) ? Math.max(0, Number(item.totalVolumeKg)) : 0,
                  exercises: item.exercises
                    .filter(function (exObj) { return exObj && typeof exObj === 'object'; })
                    .map(function (exObj) {
                      return {
                        id: String(exObj.id || ''),
                        name: String(exObj.name || 'Övning'),
                        ...(exObj.timed === true ? { timed: true } : {}),
                        ...(typeof exObj.focus === 'string' ? { focus: exObj.focus.slice(0, 80) } : {}),
                        ...(typeof exObj.goal === 'string' ? { goal: exObj.goal.slice(0, 40) } : {}),
                        ...(Number.isFinite(Number(exObj.restSeconds)) && exObj.restSeconds !== null ? { restSeconds: Math.max(0, Math.min(3600, Number(exObj.restSeconds))) } : {}),
                        ...(exObj.sessionOnly === true ? { sessionOnly: true } : {}),
                        sets: Array.isArray(exObj.sets)
                          ? exObj.sets.map(function (s) {
                              return {
                                weight: formatDisplayWeight(s && s.weight !== undefined ? s.weight : ''),
                                reps: s && s.reps !== undefined ? String(s.reps) : ''
                              };
                            })
                          : []
                      };
                    })
                };
              });
            const hasMalformedExerciseData = incomingHistory.some(function (item) {
              return !item || typeof item !== 'object' || !Array.isArray(item.exercises) ||
              item.exercises.some(function (exercise) {
                return !exercise || typeof exercise !== 'object' ||
                  (exercise.sets !== undefined && !Array.isArray(exercise.sets)) ||
                  (Array.isArray(exercise.sets) && exercise.sets.some(function (set) {
                    return !set || typeof set !== 'object';
                  }));
              });
            });
            if (hasMalformedExerciseData) {
              showToast('Ogiltig backupfil – kontrollera övningar och set i historiken.');
              return;
            }
            if (validEntries.length !== incomingHistory.length) {
              showToast('Ogiltig backupfil – alla historikpass måste innehålla en övningslista.');
              return;
            }

            let nextUnknownFields = { top: {}, data: {} };
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              const knownTopFields = ['format','schemaVersion','app','version','exportedAt','data','history','draft','customExercises','routines','activeRoutineId','preferences','unknownFields'];
              const unknownTop = {};
              Object.keys(parsed).forEach(function (key) {
                if (knownTopFields.indexOf(key) === -1) unknownTop[key] = parsed[key];
              });
              const knownDataFields = ['history','draft','customExercises','routines','activeRoutineId','preferences','unknownFields'];
              const unknownData = {};
              if (parsedData && typeof parsedData === 'object') {
                Object.keys(parsedData).forEach(function (key) {
                  if (knownDataFields.indexOf(key) === -1) unknownData[key] = parsedData[key];
                });
              }
              const priorUnknown = parsedData && parsedData.unknownFields && typeof parsedData.unknownFields === 'object'
                ? parsedData.unknownFields
                : { top: {}, data: {} };
              nextUnknownFields = {
                top: Object.assign({}, priorUnknown.top || {}, unknownTop),
                data: Object.assign({}, priorUnknown.data || {}, unknownData)
              };
            }

            const incoming = {
              history: validEntries,
              unknownFields: nextUnknownFields
            };
            if (incomingCustomExercises) incoming.customExercises = incomingCustomExercises;
            if (incomingRoutines) incoming.routines = incomingRoutines;
            const requestedActiveId = parsedData && typeof parsedData.activeRoutineId === 'string'
              ? parsedData.activeRoutineId
              : null;
            if (requestedActiveId) incoming.activeRoutineId = requestedActiveId;
            if (parsedData && parsedData.draft && typeof parsedData.draft === 'object' && !Array.isArray(parsedData.draft)) {
              incoming.draft = parsedData.draft;
            }

            pendingBackupImport = { incoming: incoming, historyCount: validEntries.length };
            const summary = [
              'Historik: ' + validEntries.length + ' pass',
              incomingCustomExercises ? 'Egna övningar: ' + incomingCustomExercises.length : 'Egna övningar: ingår inte',
              incomingRoutines ? 'Träningsupplägg: ' + incomingRoutines.length : 'Träningsupplägg: ingår inte',
              incoming.draft ? 'Träningsutkast: finns' : 'Träningsutkast: ingår inte'
            ];
            document.getElementById('backup-preview-summary').textContent = summary.join('\n');
            document.getElementById('backup-preview-status').classList.add('hidden');
            openManagedModal(
              document.getElementById('backup-preview-modal-overlay'),
              document.getElementById('backup-preview-heading'),
              backupImportTrigger
            );
          } catch (err) {
            console.error('Kunde inte förbereda backupimporten.', err);
            showToast('Backupfilen kunde inte läsas. Kontrollera att den är giltig JSON.');
          }
        };
        reader.onerror = function () {
          showToast('Backupfilen kunde inte läsas från enheten. Välj filen igen.');
        };
        reader.readAsText(file);
      });

      async function applyBackupImport(mode) {
        if (!pendingBackupImport) return;
        const actionButtons = Array.from(document.querySelectorAll('#backup-preview-actions button'));
        const status = document.getElementById('backup-preview-status');
        actionButtons.forEach(function (button) { button.disabled = true; });
        status.textContent = 'Sparar importerad data…';
        status.classList.remove('hidden');

        const storageKeys = [KEY_HISTORY, KEY_CUSTOM_EXERCISES, KEY_ROUTINES, KEY_ACTIVE_ROUTINE, KEY_DRAFT, KEY_UNKNOWN_FIELDS, KEY_DATA_VERSION];
        const previousStorage = new Map(storageKeys.map(function (key) { return [key, appStorage.getItem(key)]; }));
        const previousState = {
          historyList: historyList,
          customExercises: customExercises,
          routines: routines,
          activeRoutineId: activeRoutineId,
          draftState: draftState,
          importedUnknownFields: importedUnknownFields
        };

        try {
          const incoming = pendingBackupImport.incoming;
          const plan = window.createBackupImportPlan({
            history: historyList,
            customExercises: customExercises,
            routines: routines,
            activeRoutineId: activeRoutineId,
            draft: draftState,
            unknownFields: importedUnknownFields
          }, incoming, mode);

          historyList = plan.history;
          customExercises = plan.customExercises;
          customExercises.forEach(function (item, index) { item.order = 100 + index; });
          routines = plan.routines;
          activeRoutineId = plan.activeRoutineId;
          importedUnknownFields = plan.unknownFields;

          if (Object.prototype.hasOwnProperty.call(incoming, 'routines') && mode === 'replace') {
            activeRoutineId = incoming.activeRoutineId && routines.some(function (routine) {
              return routine.id === incoming.activeRoutineId;
            }) ? incoming.activeRoutineId : routines[0].id;
          }
          if (!routines.some(function (routine) { return routine.id === activeRoutineId; })) {
            activeRoutineId = routines[0].id;
          }

          if (Object.prototype.hasOwnProperty.call(incoming, 'customExercises') &&
              !Object.prototype.hasOwnProperty.call(incoming, 'routines')) {
            const activeRoutine = routines.find(function (routine) { return routine.id === activeRoutineId; });
            if (activeRoutine) {
              const priorCustomIds = new Set(previousState.customExercises.map(function (item) { return item.id; }));
              if (mode === 'replace') {
                activeRoutine.exerciseIds = activeRoutine.exerciseIds.filter(function (id) {
                  return !priorCustomIds.has(id);
                });
              }
              customExercises.forEach(function (item) {
                if (activeRoutine.exerciseIds.indexOf(item.id) === -1) activeRoutine.exerciseIds.push(item.id);
              });
            }
          }

          refreshRoutine();
          const activeRoutine = getActiveRoutine();
          let draftToNormalize;
          if (mode === 'replace' && Object.prototype.hasOwnProperty.call(incoming, 'draft')) {
            draftToNormalize = incoming.draft;
          } else if (mode === 'replace' && Object.prototype.hasOwnProperty.call(incoming, 'routines') &&
              activeRoutine && activeRoutine.draft) {
            draftToNormalize = activeRoutine.draft;
          } else {
            draftToNormalize = plan.draft || (activeRoutine && activeRoutine.draft);
          }

          const remappedImport = remapPassBIds({
            history: historyList,
            customExercises: customExercises,
            routines: routines,
            activeRoutineId: activeRoutineId,
            draft: draftToNormalize
          });
          historyList = remappedImport.history;
          customExercises = remappedImport.customExercises;
          routines = remappedImport.routines;
          activeRoutineId = remappedImport.activeRoutineId;
          refreshRoutine();
          const remappedActiveRoutine = getActiveRoutine();
          draftState = normalizeDraft(remappedImport.draft || (remappedActiveRoutine && remappedActiveRoutine.draft));
          if (remappedActiveRoutine) remappedActiveRoutine.draft = draftState;

          appStorage.setItem(KEY_HISTORY, JSON.stringify(historyList));
          appStorage.setItem(KEY_CUSTOM_EXERCISES, JSON.stringify(customExercises));
          appStorage.setItem(KEY_ROUTINES, JSON.stringify(routines));
          appStorage.setItem(KEY_ACTIVE_ROUTINE, activeRoutineId);
          appStorage.setItem(KEY_DRAFT, JSON.stringify(draftState));
          appStorage.setItem(KEY_UNKNOWN_FIELDS, JSON.stringify(importedUnknownFields));
          await appStorage.flush();

          const historyCount = pendingBackupImport.historyCount;
          pendingBackupImport = null;
          closeManagedModal(document.getElementById('backup-preview-modal-overlay'));
          renderRoutineSelect();
          renderWorkoutPanel();
          renderHistoryPanel();
          refreshHeaderProgress();
          showToast('Backup importerad (' + historyCount + ' pass).');
        } catch (error) {
          historyList = previousState.historyList;
          customExercises = previousState.customExercises;
          routines = previousState.routines;
          activeRoutineId = previousState.activeRoutineId;
          draftState = previousState.draftState;
          importedUnknownFields = previousState.importedUnknownFields;
          refreshRoutine();

          storageKeys.forEach(function (key) {
            const previousValue = previousStorage.get(key);
            if (previousValue === null) appStorage.removeItem(key);
            else appStorage.setItem(key, previousValue);
          });
          try {
            await appStorage.flush();
          } catch (rollbackError) {
            console.error('Kunde inte återställa lagringen efter misslyckad backupimport.', rollbackError);
          }
          console.error('Backupimporten kunde inte sparas.', error);
          status.textContent = 'Importen kunde inte sparas. Dina tidigare data har behållits så långt webbläsarens lagring tillåter.';
          renderRoutineSelect();
          renderWorkoutPanel();
          renderHistoryPanel();
          refreshHeaderProgress();
        } finally {
          actionButtons.forEach(function (button) { button.disabled = false; });
        }
      }

      function closeBackupPreviewModal() {
        pendingBackupImport = null;
        document.getElementById('backup-preview-status').classList.add('hidden');
        closeManagedModal(document.getElementById('backup-preview-modal-overlay'));
      }

      document.getElementById('backup-preview-cancel-btn').addEventListener('click', closeBackupPreviewModal);
      document.getElementById('backup-preview-replace-btn').addEventListener('click', function () {
        applyBackupImport('replace');
      });
      document.getElementById('backup-preview-merge-btn').addEventListener('click', function () {
        applyBackupImport('merge');
      });
      document.getElementById('backup-preview-modal-overlay').addEventListener('click', function (event) {
        if (event.target.id === 'backup-preview-modal-overlay') closeBackupPreviewModal();
      });

      /**
       * Fliknavigering
       */
      function saveViewState(scrollY) {
        try {
          const top = Number.isFinite(scrollY) ? scrollY : window.scrollY;
          appStorage.setItem(KEY_VIEW_STATE, JSON.stringify({
            tab: activeTabName,
            scrollY: Math.max(0, Math.round(top))
          }));
        } catch (error) {
          console.error('Kunde inte spara appens visningsläge.', error);
        }
      }

      function scheduleViewStateSave() {
        if (viewSaveTimerId !== null) window.clearTimeout(viewSaveTimerId);
        viewSaveTimerId = window.setTimeout(function () {
          viewSaveTimerId = null;
          saveViewState();
        }, 250);
      }

      /**
       * Analys-fliken
       */
      let analysisPeriod = '12';
      let analysisExerciseKey = null;
      const WEEKDAY_LABELS = ['Mån', 'Tis', 'Ons', 'Tors', 'Fre', 'Lör', 'Sön'];

      function shortDay(dateStr) {
        const parts = String(dateStr).split('-');
        return Number(parts[2]) + '/' + Number(parts[1]);
      }

      function formatNumberSv(value) {
        return Number(value).toLocaleString('sv-SE', { maximumFractionDigits: 1 });
      }

      function statTile(value, label) {
        return '<div class="stat-tile"><span class="stat-value">' + escapeHtml(value) + '</span><span class="stat-label">' + escapeHtml(label) + '</span></div>';
      }

      function analysisCard(title, subtitle, bodyHtml) {
        return '<section class="backup-card"><h2 class="analysis-title">' + escapeHtml(title) + '</h2>' +
          (subtitle ? '<p class="analysis-sub">' + escapeHtml(subtitle) + '</p>' : '') + bodyHtml + '</section>';
      }

      function renderAnalysisPanel() {
        const root = document.getElementById('analysis-root');
        if (!root) return;
        if (historyList.length === 0) {
          root.innerHTML =
            '<div class="empty-state"><h3>Ingen analys ännu</h3>' +
            '<p>Slutför ditt första pass så visas framsteg, personbästa och träningsmönster här.</p></div>';
          return;
        }

        const today = format24hDateAndTime(Date.now()).dateStr;
        const weeks = analysisPeriod === 'all' ? null : Number(analysisPeriod);
        const summary = Analytics.summarize(historyList, {
          today: today,
          weeks: weeks,
          parseWeight: parseWeightNumber,
          parseReps: parseRepsNumber,
          resolveMeta: resolveCsvMeta
        });
        const periodStart = summary.weeks.length ? summary.weeks[0].weekStart : '0000-00-00';
        const periodLabel = analysisPeriod === 'all' ? 'all tid' : 'senaste ' + analysisPeriod + ' veckorna';

        const periodBar =
          '<div class="period-bar" role="group" aria-label="Period">' +
          [['4', '4 veckor'], ['12', '12 veckor'], ['all', 'Allt']].map(function (item) {
            return '<button type="button" class="period-btn' + (analysisPeriod === item[0] ? ' active' : '') + '" data-period="' + item[0] +
              '" aria-pressed="' + (analysisPeriod === item[0] ? 'true' : 'false') + '">' + item[1] + '</button>';
          }).join('') + '</div>';

        const overview = analysisCard('Översikt', 'Under ' + periodLabel + '.',
          '<div class="stat-grid">' +
            statTile(String(summary.totals.sessions), 'pass') +
            statTile(String(summary.totals.sets), 'set') +
            statTile(summary.totals.volume >= 10000 ? formatNumberSv(summary.totals.volume / 1000) + ' t' : formatNumberSv(summary.totals.volume) + ' kg', 'volym') +
            statTile(String(summary.streak.current) + ' v', 'pågående streak') +
            statTile(String(summary.streak.longest) + ' v', 'längsta streak') +
            statTile(summary.avgDurationMin ? formatNumberSv(summary.avgDurationMin) + ' min' : '–', 'snittlängd') +
          '</div><p class="analysis-note">Streak = veckor i rad med minst ett pass. Volym = vikt × reps (tidsövningar ej inräknade).</p>');

        const perWeek = analysisCard('Pass per vecka', 'Antal pass varje vecka (veckor börjar måndag).',
          Charts.barChart(summary.weeks.map(function (w) { return { label: shortDay(w.weekStart), value: w.sessions }; }),
            { ariaLabel: 'Pass per vecka', unit: 'pass', integer: true }));

        const volumeCard = analysisCard('Volym per vecka', 'Totalt lyft per vecka i kg.',
          Charts.barChart(summary.weeks.map(function (w) { return { label: shortDay(w.weekStart), value: w.volume }; }),
            { ariaLabel: 'Volym per vecka', unit: 'kg', seriesClass: 1 }));

        const recordsHtml = summary.records.length
          ? '<ul class="record-list">' + summary.records.slice(0, 6).map(function (r) {
              const value = r.timed ? r.value + ' s' : formatNumberSv(r.value) + ' kg' + (r.reps ? ' × ' + r.reps : '');
              const prev = r.timed ? r.previous + ' s' : formatNumberSv(r.previous) + ' kg';
              return '<li class="record-item"><span><strong>' + escapeHtml(r.name) + '</strong> ' + escapeHtml(value) +
                '</span><span>' + escapeHtml(shortDay(r.date)) + ' · förut ' + escapeHtml(prev) + '</span></li>';
            }).join('') + '</ul>'
          : '<p class="analysis-sub">Inga nya personbästa under perioden ännu. Ett personbästa är en tyngre vikt (eller längre tid) än du klarat tidigare.</p>';
        const records = analysisCard('Personbästa', 'Nya rekord under ' + periodLabel + '.', recordsHtml);

        // Per övning
        const exercises = summary.exercises;
        if (!analysisExerciseKey || !exercises.some(function (e) { return e.key === analysisExerciseKey; })) {
          analysisExerciseKey = exercises.length ? exercises[0].key : null;
        }
        let exerciseCard = '';
        if (analysisExerciseKey) {
          const selected = exercises.filter(function (e) { return e.key === analysisExerciseKey; })[0];
          const points = Analytics.exerciseSeries(summary.sessionsAll, analysisExerciseKey)
            .filter(function (p) { return p.date >= periodStart; });
          const select =
            '<select id="analysis-exercise-select" class="routine-select" aria-label="Välj övning">' +
            exercises.map(function (e) {
              return '<option value="' + escapeHtml(e.key) + '"' + (e.key === analysisExerciseKey ? ' selected' : '') + '>' +
                escapeHtml(e.name) + ' (' + e.sessions + ')</option>';
            }).join('') + '</select>';
          let chartHtml;
          if (points.length === 0) {
            chartHtml = '<p class="analysis-sub">Inga pass med den här övningen under perioden.</p>';
          } else if (selected.timed) {
            chartHtml = Charts.lineChart(points.map(function (p) { return shortDay(p.date); }),
              [{ name: 'Längsta set (s)', values: points.map(function (p) { return p.maxSeconds; }) }],
              { ariaLabel: 'Längsta set per pass', unit: 's' }) +
              '<div class="chart-legend"><span class="legend-item"><span class="legend-dot ch-s0"></span>Längsta set (sekunder)</span></div>';
          } else {
            chartHtml = Charts.lineChart(points.map(function (p) { return shortDay(p.date); }), [
              { name: 'Toppvikt', values: points.map(function (p) { return p.topWeight; }) },
              { name: 'Uppskattad 1RM', values: points.map(function (p) { return p.oneRm || null; }) }
            ], { ariaLabel: 'Toppvikt och uppskattad 1RM per pass', unit: 'kg' }) +
            '<div class="chart-legend">' +
              '<span class="legend-item"><span class="legend-dot ch-s0"></span>Toppvikt (kg)</span>' +
              '<span class="legend-item"><span class="legend-dot ch-s1"></span>Uppskattad 1RM (kg)</span>' +
            '</div>' +
            '<p class="analysis-note">1RM uppskattas med Epleys formel: vikt × (1 + reps / 30).</p>';
          }
          exerciseCard = analysisCard('Utveckling per övning', 'Välj övning, siffran är antal pass.', select + '<div style="height:10px"></div>' + chartHtml);
        }

        // Muskelgrupper
        const topGroups = summary.muscleGroups.slice(0, 7);
        const restGroups = summary.muscleGroups.slice(7);
        const groupSeries = topGroups.map(function (g) { return { name: g.name, values: g.perWeek }; });
        if (restGroups.length) {
          groupSeries.push({
            name: 'Övrigt',
            values: summary.weeks.map(function (_, i) {
              return restGroups.reduce(function (sum, g) { return sum + g.perWeek[i]; }, 0);
            })
          });
        }
        const muscleCard = analysisCard('Muskelgrupper', 'Antal set per muskelgrupp och vecka.',
          Charts.stackedBarChart(summary.weeks.map(function (w) { return shortDay(w.weekStart); }), groupSeries,
            { ariaLabel: 'Set per muskelgrupp och vecka', unit: 'set', integer: true }) +
          '<div class="chart-legend">' + groupSeries.map(function (g, i) {
            const total = g.values.reduce(function (a, b) { return a + b; }, 0);
            return '<span class="legend-item"><span class="legend-dot ch-s' + (i % 8) + '"></span>' + escapeHtml(g.name) + ' (' + total + ')</span>';
          }).join('') + '</div>');

        const weekdayCard = analysisCard('Träningsdagar', 'Vilka veckodagar du tränar mest.',
          Charts.barChart(summary.weekdayCounts.map(function (n, i) { return { label: WEEKDAY_LABELS[i], value: n }; }),
            { ariaLabel: 'Pass per veckodag', unit: 'pass', seriesClass: 2, integer: true }));

        const durationCard = summary.durations.length > 1
          ? analysisCard('Passlängd', 'Minuter per pass.',
              Charts.lineChart(summary.durations.map(function (d) { return shortDay(d.date); }),
                [{ name: 'Passlängd', values: summary.durations.map(function (d) { return d.minutes; }) }],
                { ariaLabel: 'Passlängd i minuter', unit: 'min' }))
          : '';

        // Kalender: alltid de senaste 12 veckorna
        const days = {};
        summary.sessionsAll.forEach(function (s) {
          const key = Analytics.formatDay(s.dayMs);
          days[key] = (days[key] || 0) + 1;
        });
        const todayMs = Analytics.parseDay(today);
        const heatStart = Analytics.weekStartMs(todayMs) - 11 * 7 * 86400000;
        const heatCard = analysisCard('Kalender', 'Tränade dagar de senaste 12 veckorna (måndag överst).',
          Charts.heatmap(days, heatStart, 12, todayMs));

        root.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;">' +
          periodBar + overview + perWeek + volumeCard + records + exerciseCard + muscleCard + weekdayCard + durationCard + heatCard + '</div>';
      }

      document.getElementById('analysis-root').addEventListener('click', function (e) {
        const periodBtn = e.target.closest('button[data-period]');
        if (!periodBtn) return;
        analysisPeriod = periodBtn.getAttribute('data-period');
        renderAnalysisPanel();
        const again = document.querySelector('#analysis-root button[data-period="' + analysisPeriod + '"]');
        if (again) again.focus({ preventScroll: true });
      });
      document.getElementById('analysis-root').addEventListener('change', function (e) {
        if (e.target.id !== 'analysis-exercise-select') return;
        analysisExerciseKey = e.target.value;
        renderAnalysisPanel();
        const again = document.getElementById('analysis-exercise-select');
        if (again) again.focus({ preventScroll: true });
      });

      function switchActiveTab(tabName, preserveScroll) {
        activeTabName = ['history', 'analysis'].indexOf(tabName) !== -1 ? tabName : 'workout';
        ['workout', 'history', 'analysis'].forEach(function (name) {
          const isActive = activeTabName === name;
          document.getElementById('panel-' + name).classList.toggle('hidden', !isActive);
          const tabBtn = document.getElementById('tab-btn-' + name);
          tabBtn.classList.toggle('active', isActive);
          tabBtn.setAttribute('aria-current', isActive ? 'page' : 'false');
        });
        if (activeTabName === 'history') renderHistoryPanel();
        if (activeTabName === 'analysis') renderAnalysisPanel();
        if (preserveScroll) return;
        saveViewState(0);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      window.addEventListener('scroll', scheduleViewStateSave, { passive: true });
      window.addEventListener('pagehide', flushAppState);

      document.getElementById('tab-btn-workout').addEventListener('click', function () {
        switchActiveTab('workout');
      });
      document.getElementById('tab-btn-analysis').addEventListener('click', function () {
        switchActiveTab('analysis');
      });
      document.getElementById('tab-btn-history').addEventListener('click', function () {
        switchActiveTab('history');
      });

      /**
       * Toast & Inline-modal
       */
      function showToast(message) {
        const el = document.getElementById('toast-banner');
        el.textContent = message;
        el.classList.remove('hidden');
        if (toastTimerId) clearTimeout(toastTimerId);
        toastTimerId = setTimeout(function () {
          el.classList.add('hidden');
        }, 2600);
      }

      function openConfirmModal(title, bodyText, confirmText, onConfirm) {
        document.getElementById('modal-heading').textContent = title;
        document.getElementById('modal-body-text').textContent = bodyText;
        document.getElementById('modal-confirm-btn').textContent = confirmText;
        modalConfirmCallback = onConfirm;
        openManagedModal(document.getElementById('modal-overlay'));
      }

      function closeConfirmModal() {
        closeManagedModal(document.getElementById('modal-overlay'));
        modalConfirmCallback = null;
      }

      document.getElementById('modal-cancel-btn').addEventListener('click', closeConfirmModal);
      document.getElementById('modal-confirm-btn').addEventListener('click', function () {
        const fn = modalConfirmCallback;
        closeConfirmModal();
        if (typeof fn === 'function') fn();
      });

      function syncCustomExerciseType() {
        const timed = document.getElementById('custom-exercise-type').value === 'timed';
        document.getElementById('custom-exercise-reps-label').textContent = timed ? 'Sekunder per set' : 'Reps';
        document.getElementById('custom-exercise-reps').value = timed ? '60' : '10';
      }

      document.getElementById('custom-exercise-type').addEventListener('change', syncCustomExerciseType);

      function openCustomExerciseModal() {
        document.getElementById('custom-exercise-form').reset();
        document.getElementById('custom-exercise-sets').value = '3';
        document.getElementById('custom-exercise-type').value = 'reps';
        syncCustomExerciseType();
        document.getElementById('custom-exercise-rest').value = '75';
        openManagedModal(
          document.getElementById('custom-exercise-modal-overlay'),
          document.getElementById('custom-exercise-name')
        );
      }

      function closeCustomExerciseModal() {
        closeManagedModal(document.getElementById('custom-exercise-modal-overlay'));
      }

      document.getElementById('btn-add-custom-exercise').addEventListener('click', openCustomExerciseModal);
      document.getElementById('custom-exercise-cancel-btn').addEventListener('click', closeCustomExerciseModal);
      document.getElementById('custom-exercise-modal-overlay').addEventListener('click', function (e) {
        if (e.target.id === 'custom-exercise-modal-overlay') closeCustomExerciseModal();
      });

      document.getElementById('btn-open-exercise-bank').addEventListener('click', function () { openExerciseBank('routine'); });
      document.getElementById('btn-session-add-exercise').addEventListener('click', function () { openExerciseBank('session'); });
      document.getElementById('exercise-bank-close-btn').addEventListener('click', closeExerciseBank);
      document.getElementById('exercise-bank-modal-overlay').addEventListener('click', function (e) {
        if (e.target.id === 'exercise-bank-modal-overlay') closeExerciseBank();
      });
      document.getElementById('exercise-bank-search').addEventListener('input', renderExerciseBank);
      document.getElementById('exercise-bank-category').addEventListener('change', renderExerciseBank);
      document.getElementById('exercise-bank-list').addEventListener('click', function (e) {
        const item = e.target.closest('button[data-bank-id]');
        if (!item) return;
        const bankId = item.getAttribute('data-bank-id');
        const bankItem = EXERCISE_BANK.find(function (entry) { return entry.id === bankId; }) ||
          customExercises.find(function (entry) { return entry.id === bankId; });
        if (bankItem) openExerciseDetail(bankItem, true);
      });
      document.getElementById('exercise-detail-close-btn').addEventListener('click', closeExerciseDetail);
      document.getElementById('exercise-detail-modal-overlay').addEventListener('click', function (e) {
        if (e.target.id === 'exercise-detail-modal-overlay') closeExerciseDetail();
      });
      document.getElementById('exercise-detail-add-btn').addEventListener('click', function () {
        if (detailAddBankExercise) addBankExerciseToWorkout(detailAddBankExercise);
      });
      document.getElementById('exercise-detail-delete-btn').addEventListener('click', function () {
        const exercise = detailPermanentDeleteExercise;
        if (!exercise) return;
        const affected = routines.filter(function (routine) { return routine.exerciseIds.indexOf(exercise.id) !== -1; }).length;
        closeExerciseDetail();
        openConfirmModal(
          'Radera egen övning permanent?',
          '"' + exercise.name + '" tas bort permanent från ' + affected + ' träningsupplägg. Sparad historik finns kvar.',
          'Radera permanent',
          function () {
            const previousExercises = customExercises;
            customExercises = customExercises.filter(function (item) { return item.id !== exercise.id; });
            if (!saveCustomExercises()) {
              customExercises = previousExercises;
              return;
            }
            const purgeSessionRefs = function (draft) {
              if (!draft) return;
              if (draft.exercises) delete draft.exercises[exercise.id];
              if (Array.isArray(draft.extraExercises)) draft.extraExercises = draft.extraExercises.filter(function (item) { return item.id !== exercise.id; });
              if (Array.isArray(draft.order)) draft.order = draft.order.filter(function (id) { return id !== exercise.id; });
              if (draft.restOverrides) delete draft.restOverrides[exercise.id];
            };
            routines.forEach(function (routine) {
              routine.exerciseIds = routine.exerciseIds.filter(function (id) { return id !== exercise.id; });
              if (routine.overrides) delete routine.overrides[exercise.id];
              purgeSessionRefs(routine.draft);
            });
            purgeSessionRefs(draftState);
            saveRoutines();
            saveDraft();
            delete expandedTips[exercise.id];
            refreshRoutine();
            renderWorkoutPanel();
            showToast('Egen övning raderad permanent.');
          }
        );
      });

      document.getElementById('btn-edit-routine').addEventListener('click', function () {
        routineEditMode = !routineEditMode;
        renderWorkoutPanel();
      });

      document.getElementById('routine-select').addEventListener('change', function (e) {
        switchActiveRoutine(e.target.value);
      });
      document.getElementById('routine-new-btn').addEventListener('click', function () {
        openRoutineNameModal('create');
      });
      document.getElementById('routine-rename-btn').addEventListener('click', function () {
        openRoutineNameModal('rename');
      });
      document.getElementById('routine-duplicate-btn').addEventListener('click', function () {
        if (routines.length >= 100) {
          showToast('Högst 100 träningsupplägg kan sparas.');
          return;
        }
        openRoutineNameModal('duplicate');
      });
      document.getElementById('routine-delete-btn').addEventListener('click', function () {
        const routine = getActiveRoutine();
        if (!routine) return;
        if (routines.length <= 1) {
          showToast('Det måste finnas minst ett träningsupplägg.');
          return;
        }
        openConfirmModal(
          'Ta bort träningsupplägg?',
          '"' + routine.name + '" tas bort. Sparad historik påverkas inte.',
          'Ta bort',
          function () {
            routines = routines.filter(function (item) { return item.id !== routine.id; });
            activeRoutineId = routines[0].id;
            saveRoutines();
            saveActiveRoutineId();
            refreshRoutine();
            draftState = normalizeDraft(routines[0].draft || buildFreshDraft(true));
            saveDraft();
            renderRoutineSelect();
            renderWorkoutPanel();
            showToast('Träningsupplägg borttaget.');
          }
        );
      });
      document.getElementById('routine-name-cancel-btn').addEventListener('click', closeRoutineNameModal);
      document.getElementById('routine-name-modal-overlay').addEventListener('click', function (e) {
        if (e.target.id === 'routine-name-modal-overlay') closeRoutineNameModal();
      });
      document.getElementById('routine-name-form').addEventListener('submit', function (e) {
        e.preventDefault();
        const name = document.getElementById('routine-name-input').value.trim();
        if (!name) {
          showToast('Ange ett namn för träningsupplägget.');
          return;
        }
        if (routineNameMode === 'rename') {
          const routine = getActiveRoutine();
          if (routine) routine.name = name.slice(0, 60);
        } else if (routineNameMode === 'duplicate') {
          const source = getActiveRoutine();
          if (!source) {
            closeRoutineNameModal();
            return;
          }
          const duplicate = {
            id: createRoutineId(),
            name: name.slice(0, 60),
            exerciseIds: source.exerciseIds.slice(),
            overrides: JSON.parse(JSON.stringify(source.overrides || {})),
            draft: null,
            unknownFields: source.unknownFields ? JSON.parse(JSON.stringify(source.unknownFields)) : {}
          };
          routines.push(duplicate);
          activeRoutineId = duplicate.id;
          draftState = buildFreshDraft(true);
        } else {
          if (routines.length >= 100) {
            showToast('Högst 100 träningsupplägg kan sparas.');
            return;
          }
          const routine = {
            id: createRoutineId(),
            name: name.slice(0, 60),
            exerciseIds: [],
            overrides: {},
            draft: null,
            unknownFields: {}
          };
          routines.push(routine);
          activeRoutineId = routine.id;
        }
        saveRoutines();
        saveActiveRoutineId();
        refreshRoutine();
        draftState = normalizeDraft(getActiveRoutine().draft || buildFreshDraft(true));
        saveDraft();
        closeRoutineNameModal();
        renderRoutineSelect();
        renderWorkoutPanel();
        showToast(
          routineNameMode === 'rename' ? 'Namn uppdaterat.' :
          routineNameMode === 'duplicate' ? 'Kopia skapad.' :
          'Passet skapat.'
        );
      });

      document.getElementById('custom-exercise-form').addEventListener('submit', function (e) {
        e.preventDefault();
        const name = document.getElementById('custom-exercise-name').value.trim();
        const focus = document.getElementById('custom-exercise-focus').value.trim();
        const defaultSets = Number(document.getElementById('custom-exercise-sets').value);
        const timed = document.getElementById('custom-exercise-type').value === 'timed';
        const defaultReps = Number(document.getElementById('custom-exercise-reps').value);
        const restSeconds = Number(document.getElementById('custom-exercise-rest').value);
        const optional = document.getElementById('custom-exercise-optional').checked;

        if (!name || !focus) {
          showToast('Namn och fokus måste fyllas i.');
          return;
        }
        const maxReps = timed ? TimedSet.MAX_SECONDS : 100;
        if (!Number.isInteger(defaultSets) || defaultSets < 1 || defaultSets > 12 ||
            !Number.isInteger(defaultReps) || defaultReps < 1 || defaultReps > maxReps ||
            !Number.isFinite(restSeconds) || restSeconds < 0 || restSeconds > 3600) {
          showToast(timed ? 'Kontrollera set, sekunder och vilotid.' : 'Kontrollera set, reps och vilotid.');
          return;
        }
        if (customExercises.length >= 50) {
          showToast('Högst 50 egna övningar kan sparas.');
          return;
        }
        if (hasCustomExerciseName(name)) {
          showToast('Du har redan en egen övning med det namnet.');
          return;
        }

        const id = createCustomExerciseId();
        const exercise = {
          id: id,
          order: 100 + customExercises.length,
          name: name.slice(0, 80),
          focus: focus.slice(0, 80),
          priority: false,
          badgeStyle: 'badge-amber',
          goal: defaultSets + ' × ' + defaultReps + (timed ? ' s' : ''),
          defaultSets: defaultSets,
          defaultReps: String(defaultReps),
          restSeconds: restSeconds,
          optional: optional,
          timed: timed,
          tips: 'Egen övning – använd kontrollerad teknik som passar din träning.',
          custom: true
        };

        customExercises.push(exercise);
        if (!saveCustomExercises()) {
          customExercises.pop();
          return;
        }
        const activeRoutine = getActiveRoutine();
        if (activeRoutine && activeRoutine.exerciseIds.indexOf(id) === -1) {
          activeRoutine.exerciseIds.push(id);
          saveRoutines();
        }
        refreshRoutine();
        const fresh = buildFreshDraft(true);
        draftState.exercises[id] = fresh.exercises[id];
        saveDraft();
        closeCustomExerciseModal();
        renderWorkoutPanel();
        showToast('Egen övning tillagd.');
      });

      // Initiera vid sidladdning
      renderRoutineSelect();
      renderWorkoutPanel();
      switchActiveTab(activeTabName, true);
      if (draftState.sessionStartedAt) startSessionClock();
      window.requestAnimationFrame(function () {
        window.scrollTo({ top: initialViewState.scrollY, behavior: 'auto' });
      });
      if (storageFallbackMessage) showToast(storageFallbackMessage);
    })().catch(function (error) {
      console.error('Appen kunde inte starta korrekt.', error);
      const toast = document.getElementById('toast-banner');
      if (toast) {
        toast.textContent = 'Appen kunde inte starta. Ladda om sidan och kontrollera webbläsarens lagring.';
        toast.classList.remove('hidden');
      }
    });

    if ('serviceWorker' in navigator && window.isSecureContext) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./service-worker.js').catch(function (error) {
          console.error('Offline-cache kunde inte aktiveras.', error);
        });
      }, { once: true });
    }
