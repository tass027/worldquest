"""Question bank source (spec §4.4, §4.11): one question, three adapted texts (en / it / ar), same answers.

Run `python scripts/questions_src.py` to regenerate `shared/questions.json`, which both the frontend and the
Django seed command read. Kept in Python because tuples of (en, it, ar) are far less noisy than raw JSON.

Types: mcq (4 answers), tf (true/false, answer index 0 = true), photo (flag shown, 4 answers),
order (drag to sort; answers listed in the correct order), audio (a word spoken with the browser's
speech synthesis in the local language; 4 answers).
Difficulty: 1 easy, 2 medium, 3 hard. Translations must be reviewed by native speakers before release.
"""
import json
import os

QUESTIONS = []


def Q(country, cat, typ, diff, q, answers=None, correct=0, ex=("", "", ""), hint=("", "", ""), media=None):
    n = sum(1 for x in QUESTIONS if x["country"] == country) + 1
    tri = lambda t: {"en": t[0], "it": t[1], "ar": t[2]}
    item = {
        "id": f"{country}-{n:02d}", "country": country, "category": cat, "type": typ, "difficulty": diff,
        "text": tri(q), "answers": [tri(a) for a in (answers or [])], "correct": correct,
        "explanation": tri(ex), "hint": tri(hint),
    }
    if media:
        item["media"] = media
    QUESTIONS.append(item)


TRUE_FALSE = None  # tf questions use UI labels for True/False; `correct` 0 = true, 1 = false

# ---------------------------------------------------------------- Tunisia
Q("TUN", "geography", "mcq", 1, ("What is the capital of Tunisia?", "Qual è la capitale della Tunisia?", "ما هي عاصمة تونس؟"),
  [("Tunis", "Tunisi", "تونس"), ("Sfax", "Sfax", "صفاقس"), ("Sousse", "Susa", "سوسة"), ("Kairouan", "Kairouan", "القيروان")], 0,
  ("Tunis is the capital and largest city, on the Gulf of Tunis.", "Tunisi è la capitale e la città più grande, sul golfo di Tunisi.", "تونس هي العاصمة وأكبر مدينة، وتقع على خليج تونس."),
  ("It shares its name with the country.", "Ha lo stesso nome del paese.", "تحمل نفس اسم البلد."))
Q("TUN", "geography", "photo", 1, ("Which country does this flag belong to?", "A quale paese appartiene questa bandiera?", "لأي بلد ينتمي هذا العلم؟"),
  [("Turkey", "Turchia", "تركيا"), ("Tunisia", "Tunisia", "تونس"), ("Algeria", "Algeria", "الجزائر"), ("Libya", "Libia", "ليبيا")], 1,
  ("Tunisia's flag: red field, white disc, red crescent and star.", "La bandiera tunisina: campo rosso, disco bianco, mezzaluna e stella rossi.", "علم تونس: أرضية حمراء وقرص أبيض بداخله هلال ونجمة باللون الأحمر."),
  ("The crescent sits inside a white circle.", "La mezzaluna è dentro un cerchio bianco.", "الهلال داخل دائرة بيضاء."), {"kind": "flag", "id": "TUN"})
Q("TUN", "history", "mcq", 2, ("Which ancient city near Tunis was a rival of Rome?", "Quale antica città vicino a Tunisi era rivale di Roma?", "أي مدينة قديمة قرب تونس كانت منافسة لروما؟"),
  [("Carthage", "Cartagine", "قرطاج"), ("Troy", "Troia", "طروادة"), ("Sparta", "Sparta", "إسبرطة"), ("Babylon", "Babilonia", "بابل")], 0,
  ("Carthage fought Rome in the Punic Wars; its ruins are a UNESCO site.", "Cartagine combatté Roma nelle guerre puniche; le sue rovine sono patrimonio UNESCO.", "حاربت قرطاج روما في الحروب البونيقية، وآثارها مدرجة في اليونسكو."),
  ("Hannibal came from there.", "Annibale veniva da lì.", "منها جاء حنبعل."))
Q("TUN", "food", "mcq", 1, ("Which dish is a national favourite in Tunisia?", "Quale piatto è un favorito nazionale in Tunisia?", "أي طبق هو المفضل وطنيًا في تونس؟"),
  [("Couscous", "Cuscus", "الكسكسي"), ("Sushi", "Sushi", "السوشي"), ("Paella", "Paella", "الباييلا"), ("Borscht", "Boršč", "البورشت")], 0,
  ("Couscous, often with fish or lamb, is central to Tunisian cuisine.", "Il cuscus, spesso con pesce o agnello, è centrale nella cucina tunisina.", "الكسكسي، غالبًا بالسمك أو لحم الضأن، أساسي في المطبخ التونسي."),
  ("Small steamed semolina grains.", "Piccoli granelli di semola al vapore.", "حبيبات سميد صغيرة مطهوة على البخار."))
Q("TUN", "geography", "tf", 1, ("Part of the Sahara desert lies in Tunisia.", "Una parte del deserto del Sahara si trova in Tunisia.", "جزء من الصحراء الكبرى يقع في تونس."), None, 0,
  ("Southern Tunisia is in the Sahara, around Douz and Tozeur.", "Il sud della Tunisia è nel Sahara, intorno a Douz e Tozeur.", "جنوب تونس يقع في الصحراء، حول دوز وتوزر."))
Q("TUN", "culture", "audio", 2, ("Listen: which language is this greeting?", "Ascolta: in quale lingua è questo saluto?", "استمع: بأي لغة هذه التحية؟"),
  [("Tunisian Arabic", "Arabo tunisino", "العربية التونسية"), ("Japanese", "Giapponese", "اليابانية"), ("Russian", "Russo", "الروسية"), ("Italian", "Italiano", "الإيطالية")], 0,
  ("\"Aslema\" is an everyday Tunisian greeting.", "\"Aslema\" è un saluto tunisino quotidiano.", "\"عسلامة\" تحية تونسية يومية."),
  ("Spoken in North Africa.", "Parlata in Nord Africa.", "تُحكى في شمال إفريقيا."), {"kind": "speech", "text": "عسلامة", "lang": "ar-TN"})
Q("TUN", "history", "order", 3, ("Put these in chronological order (oldest first).", "Metti in ordine cronologico (dal più antico).", "رتّب الأحداث زمنيًا (الأقدم أولًا)."),
  [("Founding of Carthage", "Fondazione di Cartagine", "تأسيس قرطاج"), ("Great Mosque of Kairouan built", "Costruzione della Grande Moschea di Kairouan", "بناء جامع القيروان الكبير"), ("Independence of Tunisia (1956)", "Indipendenza della Tunisia (1956)", "استقلال تونس (1956)")], 0,
  ("Carthage ~814 BC, Kairouan mosque 670 AD, independence 1956.", "Cartagine ~814 a.C., moschea di Kairouan 670 d.C., indipendenza 1956.", "قرطاج نحو 814 ق.م، جامع القيروان 670 م، الاستقلال 1956."))
Q("TUN", "sport", "mcq", 2, ("Tunisia's national football team is nicknamed…", "La nazionale di calcio tunisina è soprannominata…", "يُلقّب المنتخب التونسي لكرة القدم بـ…"),
  [("Eagles of Carthage", "Aquile di Cartagine", "نسور قرطاج"), ("Pharaohs", "Faraoni", "الفراعنة"), ("Atlas Lions", "Leoni dell'Atlante", "أسود الأطلس"), ("Desert Foxes", "Volpi del deserto", "محاربو الصحراء")], 0,
  ("They are the Eagles of Carthage.", "Sono le Aquile di Cartagine.", "إنهم نسور قرطاج."))

# ---------------------------------------------------------------- Italy
Q("ITA", "geography", "mcq", 1, ("What is the capital of Italy?", "Qual è la capitale d'Italia?", "ما هي عاصمة إيطاليا؟"),
  [("Milan", "Milano", "ميلانو"), ("Rome", "Roma", "روما"), ("Naples", "Napoli", "نابولي"), ("Venice", "Venezia", "البندقية")], 1,
  ("Rome is the capital of Italy.", "Roma è la capitale d'Italia.", "روما هي عاصمة إيطاليا."), ("The Colosseum is there.", "Lì si trova il Colosseo.", "يوجد فيها الكولوسيوم."))
Q("ITA", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Ireland", "Irlanda", "أيرلندا"), ("Mexico", "Messico", "المكسيك"), ("Italy", "Italia", "إيطاليا"), ("Hungary", "Ungheria", "المجر")], 2,
  ("Green, white and red vertical bands: Italy.", "Bande verticali verde, bianco e rosso: Italia.", "أشرطة عمودية خضراء وبيضاء وحمراء: إيطاليا."),
  ("No emblem in the middle.", "Nessuno stemma al centro.", "لا شعار في الوسط."), {"kind": "flag", "id": "ITA"})
Q("ITA", "culture", "mcq", 2, ("Who painted the Mona Lisa?", "Chi ha dipinto la Gioconda?", "من رسم الموناليزا؟"),
  [("Leonardo da Vinci", "Leonardo da Vinci", "ليوناردو دا فينشي"), ("Michelangelo", "Michelangelo", "مايكل أنجلو"), ("Raphael", "Raffaello", "رافاييل"), ("Caravaggio", "Caravaggio", "كارافاجو")], 0,
  ("Leonardo painted it in the early 1500s.", "Leonardo la dipinse all'inizio del Cinquecento.", "رسمها ليوناردو في أوائل القرن السادس عشر."))
Q("ITA", "geography", "tf", 1, ("Italy is shaped like a boot.", "L'Italia ha la forma di uno stivale.", "شكل إيطاليا يشبه الحذاء الطويل."), None, 0,
  ("The peninsula looks like a boot kicking Sicily.", "La penisola sembra uno stivale che calcia la Sicilia.", "تبدو شبه الجزيرة كحذاء يركل صقلية."))
Q("ITA", "food", "mcq", 1, ("Which city is the home of the classic pizza Margherita?", "Quale città è la patria della pizza Margherita?", "أي مدينة هي موطن بيتزا مارغريتا؟"),
  [("Naples", "Napoli", "نابولي"), ("Turin", "Torino", "تورينو"), ("Florence", "Firenze", "فلورنسا"), ("Bologna", "Bologna", "بولونيا")], 0,
  ("Pizza Margherita is a Neapolitan classic.", "La Margherita è un classico napoletano.", "مارغريتا من كلاسيكيات نابولي."))
Q("ITA", "geography", "mcq", 2, ("Which active volcano stands in Sicily?", "Quale vulcano attivo si trova in Sicilia?", "أي بركان نشط يقع في صقلية؟"),
  [("Vesuvius", "Vesuvio", "فيزوف"), ("Etna", "Etna", "إتنا"), ("Fuji", "Fuji", "فوجي"), ("Teide", "Teide", "تيدي")], 1,
  ("Mount Etna is Europe's highest active volcano.", "L'Etna è il vulcano attivo più alto d'Europa.", "جبل إتنا هو أعلى بركان نشط في أوروبا."))
Q("ITA", "culture", "audio", 2, ("Listen: which language is this?", "Ascolta: che lingua è?", "استمع: ما هذه اللغة؟"),
  [("Spanish", "Spagnolo", "الإسبانية"), ("Italian", "Italiano", "الإيطالية"), ("Portuguese", "Portoghese", "البرتغالية"), ("French", "Francese", "الفرنسية")], 1,
  ("\"Buongiorno, come stai?\" is Italian.", "\"Buongiorno, come stai?\" è italiano.", "\"بونجورنو، كومي ستاي؟\" بالإيطالية."), media={"kind": "speech", "text": "Buongiorno, come stai?", "lang": "it-IT"})
Q("ITA", "history", "order", 3, ("Order these from oldest to newest.", "Ordina dal più antico al più recente.", "رتّب من الأقدم إلى الأحدث."),
  [("Roman Empire", "Impero romano", "الإمبراطورية الرومانية"), ("Renaissance", "Rinascimento", "عصر النهضة"), ("Unification of Italy (1861)", "Unità d'Italia (1861)", "توحيد إيطاليا (1861)")], 0,
  ("Antiquity, then the 15th–16th century Renaissance, then unification in 1861.", "Antichità, poi Rinascimento (XV–XVI sec.), poi Unità nel 1861.", "العصور القديمة، ثم النهضة (ق15–16)، ثم التوحيد عام 1861."))

# ---------------------------------------------------------------- France
Q("FRA", "geography", "mcq", 1, ("What is the capital of France?", "Qual è la capitale della Francia?", "ما هي عاصمة فرنسا؟"),
  [("Lyon", "Lione", "ليون"), ("Marseille", "Marsiglia", "مرسيليا"), ("Paris", "Parigi", "باريس"), ("Nice", "Nizza", "نيس")], 2,
  ("Paris, on the Seine.", "Parigi, sulla Senna.", "باريس على نهر السين."))
Q("FRA", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Netherlands", "Paesi Bassi", "هولندا"), ("France", "Francia", "فرنسا"), ("Russia", "Russia", "روسيا"), ("Italy", "Italia", "إيطاليا")], 1,
  ("Blue, white, red vertical bands: the French tricolour.", "Blu, bianco, rosso in verticale: il tricolore francese.", "أزرق وأبيض وأحمر عموديًا: العلم الفرنسي."), media={"kind": "flag", "id": "FRA"})
Q("FRA", "culture", "mcq", 1, ("Which famous museum houses the Mona Lisa?", "Quale famoso museo ospita la Gioconda?", "أي متحف شهير يضم الموناليزا؟"),
  [("The Louvre", "Il Louvre", "متحف اللوفر"), ("The Prado", "Il Prado", "متحف برادو"), ("The Uffizi", "Gli Uffizi", "معرض أوفيزي"), ("The Hermitage", "L'Ermitage", "متحف الإرميتاج")], 0,
  ("The Louvre in Paris is the world's most visited museum.", "Il Louvre di Parigi è il museo più visitato al mondo.", "اللوفر في باريس هو أكثر المتاحف زيارة في العالم."))
Q("FRA", "geography", "mcq", 2, ("What is the highest mountain in the Alps, on the French–Italian border?", "Qual è la montagna più alta delle Alpi, al confine franco-italiano?", "ما أعلى جبل في جبال الألب على الحدود الفرنسية الإيطالية؟"),
  [("Matterhorn", "Cervino", "ماترهورن"), ("Mont Blanc", "Monte Bianco", "مون بلان"), ("Eiger", "Eiger", "آيغر"), ("Aneto", "Aneto", "أنيتو")], 1,
  ("Mont Blanc reaches about 4,800 m.", "Il Monte Bianco raggiunge circa 4.800 m.", "يبلغ ارتفاع مون بلان نحو 4800 م."))
Q("FRA", "sport", "tf", 1, ("The Tour de France is a famous cycling race.", "Il Tour de France è una famosa corsa ciclistica.", "طواف فرنسا سباق دراجات شهير."), None, 0,
  ("Held every July since 1903.", "Si corre ogni luglio dal 1903.", "يُقام كل يوليو منذ 1903."))
Q("FRA", "food", "mcq", 2, ("Which bread is a French icon?", "Quale pane è un'icona francese?", "أي خبز يُعدّ رمزًا فرنسيًا؟"),
  [("Baguette", "Baguette", "الباغيت"), ("Naan", "Naan", "النان"), ("Pita", "Pita", "خبز البيتا"), ("Tortilla", "Tortilla", "التورتيا")], 0,
  ("The baguette's craft is on UNESCO's intangible heritage list.", "L'arte della baguette è patrimonio immateriale UNESCO.", "حرفة الباغيت مدرجة في التراث غير المادي لليونسكو."))
Q("FRA", "culture", "audio", 1, ("Listen: which language is this?", "Ascolta: che lingua è?", "استمع: ما هذه اللغة؟"),
  [("French", "Francese", "الفرنسية"), ("German", "Tedesco", "الألمانية"), ("Italian", "Italiano", "الإيطالية"), ("Arabic", "Arabo", "العربية")], 0,
  ("\"Bonjour, comment allez-vous ?\" is French.", "\"Bonjour, comment allez-vous ?\" è francese.", "\"بونجور، كومون تاليه فو؟\" بالفرنسية."), media={"kind": "speech", "text": "Bonjour, comment allez-vous ?", "lang": "fr-FR"})
Q("FRA", "history", "mcq", 3, ("In which year did the French Revolution begin?", "In che anno iniziò la Rivoluzione francese?", "في أي عام بدأت الثورة الفرنسية؟"),
  [("1689", "1689", "1689"), ("1789", "1789", "1789"), ("1848", "1848", "1848"), ("1815", "1815", "1815")], 1,
  ("It began in 1789 with the storming of the Bastille.", "Iniziò nel 1789 con la presa della Bastiglia.", "بدأت عام 1789 باقتحام سجن الباستيل."))

# ---------------------------------------------------------------- Spain
Q("ESP", "geography", "mcq", 1, ("What is the capital of Spain?", "Qual è la capitale della Spagna?", "ما هي عاصمة إسبانيا؟"),
  [("Barcelona", "Barcellona", "برشلونة"), ("Seville", "Siviglia", "إشبيلية"), ("Madrid", "Madrid", "مدريد"), ("Valencia", "Valencia", "فالنسيا")], 2,
  ("Madrid is at the centre of the peninsula.", "Madrid è al centro della penisola.", "مدريد في وسط شبه الجزيرة."))
Q("ESP", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Spain", "Spagna", "إسبانيا"), ("Portugal", "Portogallo", "البرتغال"), ("Colombia", "Colombia", "كولومبيا"), ("Germany", "Germania", "ألمانيا")], 0,
  ("Red-yellow-red horizontal bands, the yellow twice as wide.", "Rosso-giallo-rosso orizzontali, il giallo largo il doppio.", "أحمر-أصفر-أحمر أفقيًا، والأصفر بضعف العرض."), media={"kind": "flag", "id": "ESP"})
Q("ESP", "culture", "mcq", 2, ("The Alhambra palace is in which city?", "In quale città si trova l'Alhambra?", "في أي مدينة يقع قصر الحمراء؟"),
  [("Granada", "Granada", "غرناطة"), ("Toledo", "Toledo", "طليطلة"), ("Bilbao", "Bilbao", "بلباو"), ("Madrid", "Madrid", "مدريد")], 0,
  ("The Alhambra was built in Granada mainly in the 13th–14th centuries.", "L'Alhambra fu costruita a Granada soprattutto tra XIII e XIV secolo.", "بُني قصر الحمراء في غرناطة أساسًا بين القرنين 13 و14."))
Q("ESP", "food", "mcq", 1, ("Paella comes originally from which region?", "La paella è originaria di quale regione?", "من أي منطقة يأتي طبق الباييلا أصلًا؟"),
  [("Valencia", "Valencia", "فالنسيا"), ("Galicia", "Galizia", "غاليسيا"), ("Basque Country", "Paesi Baschi", "إقليم الباسك"), ("Catalonia", "Catalogna", "كتالونيا")], 0,
  ("Paella is a rice dish from Valencia.", "La paella è un piatto di riso di Valencia.", "الباييلا طبق أرز من فالنسيا."))
Q("ESP", "culture", "tf", 1, ("Flamenco is a traditional dance and music from Andalusia.", "Il flamenco è una danza e musica tradizionale dell'Andalusia.", "الفلامنكو رقص وموسيقى تقليدية من الأندلس."), None, 0,
  ("Flamenco is UNESCO intangible heritage.", "Il flamenco è patrimonio immateriale UNESCO.", "الفلامنكو تراث غير مادي لدى اليونسكو."))
Q("ESP", "culture", "mcq", 2, ("Which architect designed the Sagrada Família?", "Quale architetto progettò la Sagrada Família?", "أي مهندس صمّم كنيسة ساغرادا فاميليا؟"),
  [("Antoni Gaudí", "Antoni Gaudí", "أنطوني غاودي"), ("Le Corbusier", "Le Corbusier", "لو كوربوزييه"), ("Renzo Piano", "Renzo Piano", "رينزو بيانو"), ("Zaha Hadid", "Zaha Hadid", "زها حديد")], 0,
  ("Gaudí worked on it from 1883 until 1926.", "Gaudí ci lavorò dal 1883 al 1926.", "عمل عليها غاودي من 1883 حتى 1926."))
Q("ESP", "culture", "audio", 1, ("Listen: which language is this?", "Ascolta: che lingua è?", "استمع: ما هذه اللغة؟"),
  [("Italian", "Italiano", "الإيطالية"), ("Spanish", "Spagnolo", "الإسبانية"), ("Greek", "Greco", "اليونانية"), ("Turkish", "Turco", "التركية")], 1,
  ("\"Hola, ¿qué tal?\" is Spanish.", "\"Hola, ¿qué tal?\" è spagnolo.", "\"أولا، كي تال؟\" بالإسبانية."), media={"kind": "speech", "text": "Hola, ¿qué tal?", "lang": "es-ES"})
Q("ESP", "geography", "mcq", 3, ("Which islands in the Atlantic belong to Spain?", "Quali isole dell'Atlantico appartengono alla Spagna?", "أي جزر في المحيط الأطلسي تتبع إسبانيا؟"),
  [("Azores", "Azzorre", "جزر الأزور"), ("Canary Islands", "Isole Canarie", "جزر الكناري"), ("Madeira", "Madera", "ماديرا"), ("Cape Verde", "Capo Verde", "الرأس الأخضر")], 1,
  ("The Canary Islands lie off the coast of Morocco.", "Le Canarie si trovano al largo del Marocco.", "تقع جزر الكناري قبالة سواحل المغرب."))

# ---------------------------------------------------------------- Egypt
Q("EGY", "geography", "mcq", 1, ("What is the capital of Egypt?", "Qual è la capitale dell'Egitto?", "ما هي عاصمة مصر؟"),
  [("Alexandria", "Alessandria", "الإسكندرية"), ("Cairo", "Il Cairo", "القاهرة"), ("Luxor", "Luxor", "الأقصر"), ("Giza", "Giza", "الجيزة")], 1,
  ("Cairo is the largest city in the Arab world.", "Il Cairo è la città più grande del mondo arabo.", "القاهرة أكبر مدينة في العالم العربي."))
Q("EGY", "geography", "mcq", 1, ("Which river flows through Egypt?", "Quale fiume attraversa l'Egitto?", "أي نهر يجري في مصر؟"),
  [("The Nile", "Il Nilo", "النيل"), ("The Amazon", "Il Rio delle Amazzoni", "الأمازون"), ("The Danube", "Il Danubio", "الدانوب"), ("The Ganges", "Il Gange", "الغانج")], 0,
  ("The Nile is one of the longest rivers in the world.", "Il Nilo è uno dei fiumi più lunghi del mondo.", "النيل من أطول أنهار العالم."))
Q("EGY", "geography", "photo", 2, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Syria", "Siria", "سوريا"), ("Iraq", "Iraq", "العراق"), ("Egypt", "Egitto", "مصر"), ("Yemen", "Yemen", "اليمن")], 2,
  ("Red-white-black with the golden Eagle of Saladin.", "Rosso-bianco-nero con l'aquila dorata di Saladino.", "أحمر-أبيض-أسود مع نسر صلاح الدين الذهبي."),
  ("Look at the golden bird.", "Guarda l'uccello dorato.", "انظر إلى الطائر الذهبي."), {"kind": "flag", "id": "EGY"})
Q("EGY", "history", "mcq", 2, ("The Great Pyramid stands at…", "La Grande Piramide si trova a…", "يقع الهرم الأكبر في…"),
  [("Giza", "Giza", "الجيزة"), ("Aswan", "Assuan", "أسوان"), ("Petra", "Petra", "البتراء"), ("Carthage", "Cartagine", "قرطاج")], 0,
  ("Built for the pharaoh Khufu around 2560 BC.", "Costruita per il faraone Cheope intorno al 2560 a.C.", "بُني للفرعون خوفو نحو 2560 ق.م."))
Q("EGY", "history", "tf", 1, ("Ancient Egyptians wrote with hieroglyphs.", "Gli antichi egizi scrivevano con i geroglifici.", "كتب المصريون القدماء بالهيروغليفية."), None, 0,
  ("The Rosetta Stone helped decode them in the 1820s.", "La Stele di Rosetta aiutò a decifrarli negli anni 1820.", "ساعد حجر رشيد على فك رموزها في عشرينيات القرن التاسع عشر."))
Q("EGY", "food", "mcq", 2, ("Which dish of rice, lentils and pasta is a street-food favourite in Egypt?", "Quale piatto di riso, lenticchie e pasta è un cibo di strada amato in Egitto?", "أي طبق من الأرز والعدس والمعكرونة من أشهر أكلات الشارع في مصر؟"),
  [("Koshari", "Koshari", "الكشري"), ("Tagine", "Tajine", "الطاجين"), ("Falafel", "Falafel", "الفلافل"), ("Shawarma", "Shawarma", "الشاورما")], 0,
  ("Koshari is topped with tomato sauce and crispy onions.", "Il koshari è condito con salsa di pomodoro e cipolle croccanti.", "يُزيَّن الكشري بصلصة الطماطم والبصل المقرمش."))
Q("EGY", "geography", "mcq", 3, ("Which canal links the Mediterranean to the Red Sea?", "Quale canale collega il Mediterraneo al Mar Rosso?", "أي قناة تربط البحر المتوسط بالبحر الأحمر؟"),
  [("Panama Canal", "Canale di Panama", "قناة بنما"), ("Suez Canal", "Canale di Suez", "قناة السويس"), ("Kiel Canal", "Canale di Kiel", "قناة كيل"), ("Corinth Canal", "Canale di Corinto", "قناة كورنث")], 1,
  ("The Suez Canal opened in 1869.", "Il canale di Suez fu aperto nel 1869.", "افتُتحت قناة السويس عام 1869."))
Q("EGY", "history", "order", 3, ("Order these from oldest to newest.", "Ordina dal più antico al più recente.", "رتّب من الأقدم إلى الأحدث."),
  [("Great Pyramid of Giza", "Grande Piramide di Giza", "الهرم الأكبر بالجيزة"), ("Library of Alexandria", "Biblioteca di Alessandria", "مكتبة الإسكندرية"), ("Opening of the Suez Canal", "Apertura del canale di Suez", "افتتاح قناة السويس")], 0,
  ("~2560 BC, ~3rd century BC, 1869.", "~2560 a.C., ~III secolo a.C., 1869.", "نحو 2560 ق.م، نحو القرن 3 ق.م، 1869."))

# ---------------------------------------------------------------- Japan
Q("JPN", "geography", "mcq", 1, ("What is the capital of Japan?", "Qual è la capitale del Giappone?", "ما هي عاصمة اليابان؟"),
  [("Kyoto", "Kyoto", "كيوتو"), ("Osaka", "Osaka", "أوساكا"), ("Tokyo", "Tokyo", "طوكيو"), ("Hiroshima", "Hiroshima", "هيروشيما")], 2,
  ("Tokyo has been the capital since 1868.", "Tokyo è la capitale dal 1868.", "طوكيو عاصمة منذ 1868."))
Q("JPN", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Bangladesh", "Bangladesh", "بنغلاديش"), ("Japan", "Giappone", "اليابان"), ("South Korea", "Corea del Sud", "كوريا الجنوبية"), ("Palau", "Palau", "بالاو")], 1,
  ("A red sun disc on white: the Hinomaru.", "Un disco solare rosso su bianco: l'Hinomaru.", "قرص شمس أحمر على أبيض: هينومارو."), media={"kind": "flag", "id": "JPN"})
Q("JPN", "geography", "mcq", 2, ("What is Japan's highest mountain?", "Qual è la montagna più alta del Giappone?", "ما أعلى جبل في اليابان؟"),
  [("Mount Fuji", "Monte Fuji", "جبل فوجي"), ("Mount Aso", "Monte Aso", "جبل آسو"), ("Mount Everest", "Monte Everest", "جبل إيفرست"), ("Mount Kita", "Monte Kita", "جبل كيتا")], 0,
  ("Fuji rises to 3,776 m.", "Il Fuji raggiunge 3.776 m.", "يرتفع فوجي إلى 3776 م."))
Q("JPN", "culture", "tf", 1, ("Cherry blossom viewing in spring is called hanami.", "Ammirare i ciliegi in fiore in primavera si chiama hanami.", "تُسمّى مشاهدة أزهار الكرز في الربيع هانامي."), None, 0,
  ("Hanami means \"flower viewing\".", "Hanami significa \"guardare i fiori\".", "هانامي تعني \"مشاهدة الزهور\"."))
Q("JPN", "sport", "mcq", 2, ("Which wrestling sport is traditional in Japan?", "Quale lotta è tradizionale in Giappone?", "أي رياضة مصارعة تقليدية في اليابان؟"),
  [("Sumo", "Sumo", "السومو"), ("Capoeira", "Capoeira", "الكابويرا"), ("Sambo", "Sambo", "السامبو"), ("Kabaddi", "Kabaddi", "الكبادي")], 0,
  ("Sumo has been practised for centuries.", "Il sumo si pratica da secoli.", "تُمارس السومو منذ قرون."))
Q("JPN", "culture", "audio", 1, ("Listen: which language is this greeting?", "Ascolta: in quale lingua è questo saluto?", "استمع: بأي لغة هذه التحية؟"),
  [("Chinese", "Cinese", "الصينية"), ("Korean", "Coreano", "الكورية"), ("Japanese", "Giapponese", "اليابانية"), ("Thai", "Thailandese", "التايلاندية")], 2,
  ("\"Konnichiwa\" means hello in Japanese.", "\"Konnichiwa\" significa ciao in giapponese.", "\"كونيتشيوا\" تعني مرحبًا باليابانية."), media={"kind": "speech", "text": "こんにちは", "lang": "ja-JP"})
Q("JPN", "culture", "mcq", 3, ("How many main islands make up Japan?", "Quante isole principali formano il Giappone?", "كم عدد الجزر الرئيسية التي تتكون منها اليابان؟"),
  [("Two", "Due", "اثنتان"), ("Four", "Quattro", "أربع"), ("Seven", "Sette", "سبع"), ("Twelve", "Dodici", "اثنتا عشرة")], 1,
  ("Honshu, Hokkaido, Kyushu and Shikoku.", "Honshu, Hokkaido, Kyushu e Shikoku.", "هونشو وهوكايدو وكيوشو وشيكوكو."))
Q("JPN", "food", "mcq", 1, ("Which dish pairs vinegared rice with fish or vegetables?", "Quale piatto unisce riso all'aceto con pesce o verdure?", "أي طبق يجمع الأرز المتبّل بالخل مع السمك أو الخضار؟"),
  [("Sushi", "Sushi", "السوشي"), ("Ramen", "Ramen", "الرامن"), ("Tempura", "Tempura", "التمبورا"), ("Mochi", "Mochi", "الموتشي")], 0,
  ("Sushi is defined by its seasoned rice.", "Il sushi è definito dal suo riso condito.", "يُعرَّف السوشي بأرزه المتبّل."))

# ---------------------------------------------------------------- Russia
Q("RUS", "geography", "mcq", 1, ("What is the capital of Russia?", "Qual è la capitale della Russia?", "ما هي عاصمة روسيا؟"),
  [("Saint Petersburg", "San Pietroburgo", "سانت بطرسبرغ"), ("Moscow", "Mosca", "موسكو"), ("Kazan", "Kazan", "قازان"), ("Novosibirsk", "Novosibirsk", "نوفوسيبيرسك")], 1,
  ("Moscow is the capital and largest city.", "Mosca è la capitale e la città più grande.", "موسكو هي العاصمة وأكبر مدينة."))
Q("RUS", "geography", "tf", 1, ("Russia is the largest country in the world by area.", "La Russia è il paese più grande del mondo per superficie.", "روسيا أكبر دولة في العالم مساحةً."), None, 0,
  ("It spans 11 time zones.", "Si estende su 11 fusi orari.", "تمتد على 11 منطقة زمنية."))
Q("RUS", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Slovenia", "Slovenia", "سلوفينيا"), ("Serbia", "Serbia", "صربيا"), ("Netherlands", "Paesi Bassi", "هولندا"), ("Russia", "Russia", "روسيا")], 3,
  ("White, blue and red horizontal bands.", "Bande orizzontali bianca, blu e rossa.", "أشرطة أفقية بيضاء وزرقاء وحمراء."), media={"kind": "flag", "id": "RUS"})
Q("RUS", "geography", "mcq", 2, ("Which is the deepest lake in the world, in Siberia?", "Qual è il lago più profondo del mondo, in Siberia?", "ما أعمق بحيرة في العالم، في سيبيريا؟"),
  [("Lake Baikal", "Lago Bajkal", "بحيرة بايكال"), ("Lake Ladoga", "Lago Ladoga", "بحيرة لادوغا"), ("Caspian Sea", "Mar Caspio", "بحر قزوين"), ("Lake Onega", "Lago Onega", "بحيرة أونيغا")], 0,
  ("Baikal is over 1,600 m deep.", "Il Bajkal supera i 1.600 m di profondità.", "يزيد عمق بايكال على 1600 م."))
Q("RUS", "culture", "mcq", 2, ("Which composer wrote the ballet Swan Lake?", "Quale compositore scrisse il balletto Il lago dei cigni?", "أي مؤلف كتب باليه بحيرة البجع؟"),
  [("Tchaikovsky", "Čajkovskij", "تشايكوفسكي"), ("Mozart", "Mozart", "موتسارت"), ("Verdi", "Verdi", "فيردي"), ("Chopin", "Chopin", "شوبان")], 0,
  ("Pyotr Tchaikovsky composed it in 1875–76.", "Pëtr Čajkovskij lo compose nel 1875–76.", "ألّفه بيوتر تشايكوفسكي عام 1875–1876."))
Q("RUS", "culture", "audio", 2, ("Listen: which language is this?", "Ascolta: che lingua è?", "استمع: ما هذه اللغة؟"),
  [("Polish", "Polacco", "البولندية"), ("Russian", "Russo", "الروسية"), ("Greek", "Greco", "اليونانية"), ("Japanese", "Giapponese", "اليابانية")], 1,
  ("\"Privet, kak dela?\" is Russian.", "\"Privet, kak dela?\" è russo.", "\"بريفيت، كاك ديلا؟\" بالروسية."), media={"kind": "speech", "text": "Привет, как дела?", "lang": "ru-RU"})
Q("RUS", "culture", "mcq", 3, ("Which railway crosses Russia from Moscow to Vladivostok?", "Quale ferrovia attraversa la Russia da Mosca a Vladivostok?", "أي سكة حديد تعبر روسيا من موسكو إلى فلاديفوستوك؟"),
  [("Orient Express", "Orient Express", "قطار الشرق السريع"), ("Trans-Siberian", "Transiberiana", "العابر لسيبيريا"), ("Shinkansen", "Shinkansen", "شينكانسن"), ("Ghan", "Ghan", "ذا غان")], 1,
  ("About 9,300 km long.", "Lunga circa 9.300 km.", "يبلغ طولها نحو 9300 كم."))
Q("RUS", "food", "mcq", 1, ("Borscht is a soup made mainly with…", "Il boršč è una zuppa fatta soprattutto con…", "يُصنع حساء البورشت أساسًا من…"),
  [("Beetroot", "Barbabietola", "الشمندر"), ("Pumpkin", "Zucca", "اليقطين"), ("Corn", "Mais", "الذرة"), ("Fish", "Pesce", "السمك")], 0,
  ("Beetroot gives borscht its deep red colour.", "La barbabietola dà al boršč il suo rosso intenso.", "يمنح الشمندر البورشت لونه الأحمر."))

# ---------------------------------------------------------------- Brazil
Q("BRA", "geography", "mcq", 1, ("What is the capital of Brazil?", "Qual è la capitale del Brasile?", "ما هي عاصمة البرازيل؟"),
  [("Rio de Janeiro", "Rio de Janeiro", "ريو دي جانيرو"), ("São Paulo", "San Paolo", "ساو باولو"), ("Brasília", "Brasilia", "برازيليا"), ("Salvador", "Salvador", "سلفادور")], 2,
  ("Brasília became the capital in 1960.", "Brasilia è capitale dal 1960.", "أصبحت برازيليا العاصمة عام 1960."), ("A planned modern city.", "Una città moderna pianificata.", "مدينة حديثة مخطط لها."))
Q("BRA", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Brazil", "Brasile", "البرازيل"), ("Jamaica", "Giamaica", "جامايكا"), ("Gabon", "Gabon", "الغابون"), ("Portugal", "Portogallo", "البرتغال")], 0,
  ("Green field, yellow rhombus, blue starry globe.", "Campo verde, rombo giallo, globo blu stellato.", "أرضية خضراء ومعيّن أصفر وكرة زرقاء مرصعة بالنجوم."), media={"kind": "flag", "id": "BRA"})
Q("BRA", "culture", "mcq", 1, ("What is the main language of Brazil?", "Qual è la lingua principale del Brasile?", "ما اللغة الرئيسية في البرازيل؟"),
  [("Spanish", "Spagnolo", "الإسبانية"), ("Portuguese", "Portoghese", "البرتغالية"), ("French", "Francese", "الفرنسية"), ("English", "Inglese", "الإنجليزية")], 1,
  ("Brazil is the largest Portuguese-speaking country.", "Il Brasile è il più grande paese lusofono.", "البرازيل أكبر بلد ناطق بالبرتغالية."))
Q("BRA", "geography", "tf", 1, ("Most of the Amazon rainforest is in Brazil.", "La maggior parte della foresta amazzonica è in Brasile.", "يقع معظم غابات الأمازون المطيرة في البرازيل."), None, 0,
  ("About 60% of it lies in Brazil.", "Circa il 60% si trova in Brasile.", "نحو 60% منها في البرازيل."))
Q("BRA", "sport", "mcq", 2, ("How many football World Cups has Brazil won (as of 2026)?", "Quanti Mondiali di calcio ha vinto il Brasile (al 2026)?", "كم كأس عالم لكرة القدم فازت بها البرازيل (حتى 2026)؟"),
  [("Three", "Tre", "ثلاث"), ("Four", "Quattro", "أربع"), ("Five", "Cinque", "خمس"), ("Six", "Sei", "ست")], 2,
  ("1958, 1962, 1970, 1994 and 2002.", "1958, 1962, 1970, 1994 e 2002.", "1958 و1962 و1970 و1994 و2002."))
Q("BRA", "culture", "mcq", 2, ("Which martial art mixes dance, music and acrobatics?", "Quale arte marziale unisce danza, musica e acrobazie?", "أي فن قتالي يمزج الرقص والموسيقى والحركات البهلوانية؟"),
  [("Capoeira", "Capoeira", "الكابويرا"), ("Judo", "Judo", "الجودو"), ("Karate", "Karate", "الكاراتيه"), ("Fencing", "Scherma", "المبارزة")], 0,
  ("Capoeira was created by Afro-Brazilians.", "La capoeira fu creata dagli afro-brasiliani.", "ابتكرها البرازيليون من أصول إفريقية."))
Q("BRA", "culture", "audio", 2, ("Listen: which language is this?", "Ascolta: che lingua è?", "استمع: ما هذه اللغة؟"),
  [("Portuguese", "Portoghese", "البرتغالية"), ("Spanish", "Spagnolo", "الإسبانية"), ("Italian", "Italiano", "الإيطالية"), ("Romanian", "Rumeno", "الرومانية")], 0,
  ("\"Olá, tudo bem?\" is Brazilian Portuguese.", "\"Olá, tudo bem?\" è portoghese brasiliano.", "\"أولا، تودو باي؟\" بالبرتغالية البرازيلية."), media={"kind": "speech", "text": "Olá, tudo bem?", "lang": "pt-BR"})
Q("BRA", "geography", "mcq", 3, ("Rio de Janeiro's famous statue overlooking the city is…", "La celebre statua che domina Rio de Janeiro è…", "التمثال الشهير المطل على ريو دي جانيرو هو…"),
  [("Christ the Redeemer", "Cristo Redentore", "تمثال المسيح الفادي"), ("Statue of Liberty", "Statua della Libertà", "تمثال الحرية"), ("The Thinker", "Il Pensatore", "المفكر"), ("Motherland Calls", "La Madre Patria chiama", "نداء الوطن الأم")], 0,
  ("Completed in 1931 on Corcovado mountain.", "Completata nel 1931 sul Corcovado.", "اكتمل عام 1931 على جبل كوركوفادو."))

# ---------------------------------------------------------------- India
Q("IND", "geography", "mcq", 1, ("What is the capital of India?", "Qual è la capitale dell'India?", "ما هي عاصمة الهند؟"),
  [("Mumbai", "Mumbai", "مومباي"), ("New Delhi", "Nuova Delhi", "نيودلهي"), ("Kolkata", "Calcutta", "كولكاتا"), ("Bengaluru", "Bangalore", "بنغالور")], 1,
  ("New Delhi is the seat of government.", "Nuova Delhi è la sede del governo.", "نيودلهي مقر الحكومة."))
Q("IND", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Niger", "Niger", "النيجر"), ("Ireland", "Irlanda", "أيرلندا"), ("India", "India", "الهند"), ("Ivory Coast", "Costa d'Avorio", "ساحل العاج")], 2,
  ("Saffron, white and green with the blue Ashoka Chakra.", "Zafferano, bianco e verde con il Chakra di Ashoka blu.", "زعفراني وأبيض وأخضر مع عجلة أشوكا الزرقاء."), media={"kind": "flag", "id": "IND"})
Q("IND", "culture", "mcq", 1, ("The Taj Mahal is located in…", "Il Taj Mahal si trova a…", "يقع تاج محل في…"),
  [("Agra", "Agra", "أغرا"), ("Jaipur", "Jaipur", "جايبور"), ("Goa", "Goa", "غوا"), ("Chennai", "Chennai", "تشيناي")], 0,
  ("Built in the 17th century in Agra.", "Costruito nel XVII secolo ad Agra.", "بُني في القرن السابع عشر في أغرا."))
Q("IND", "sport", "mcq", 1, ("Which bat-and-ball sport is hugely popular in India?", "Quale sport con mazza e palla è popolarissimo in India?", "أي رياضة بالمضرب والكرة تحظى بشعبية هائلة في الهند؟"),
  [("Baseball", "Baseball", "البيسبول"), ("Cricket", "Cricket", "الكريكيت"), ("Hockey on ice", "Hockey su ghiaccio", "هوكي الجليد"), ("Golf", "Golf", "الغولف")], 1,
  ("Cricket is followed by hundreds of millions.", "Il cricket è seguito da centinaia di milioni.", "يتابع الكريكيت مئات الملايين."))
Q("IND", "geography", "tf", 2, ("The Ganges is considered a sacred river in India.", "Il Gange è considerato un fiume sacro in India.", "يُعدّ نهر الغانج نهرًا مقدسًا في الهند."), None, 0,
  ("It flows from the Himalayas to the Bay of Bengal.", "Scorre dall'Himalaya al golfo del Bengala.", "يجري من الهيمالايا إلى خليج البنغال."))
Q("IND", "food", "mcq", 2, ("Which spice gives many curries their yellow colour?", "Quale spezia dà a molti curry il colore giallo?", "أي توابل تمنح الكثير من أطباق الكاري لونها الأصفر؟"),
  [("Turmeric", "Curcuma", "الكركم"), ("Cinnamon", "Cannella", "القرفة"), ("Pepper", "Pepe", "الفلفل"), ("Clove", "Chiodo di garofano", "القرنفل")], 0,
  ("Turmeric (haldi) is used daily in Indian cooking.", "La curcuma (haldi) si usa ogni giorno nella cucina indiana.", "يُستخدم الكركم يوميًا في الطبخ الهندي."))
Q("IND", "culture", "audio", 2, ("Listen: which language is this greeting?", "Ascolta: in quale lingua è questo saluto?", "استمع: بأي لغة هذه التحية؟"),
  [("Hindi", "Hindi", "الهندية"), ("Turkish", "Turco", "التركية"), ("Persian", "Persiano", "الفارسية"), ("Thai", "Thailandese", "التايلاندية")], 0,
  ("\"Namaste\" is a Hindi greeting.", "\"Namaste\" è un saluto in hindi.", "\"ناماستي\" تحية بالهندية."), media={"kind": "speech", "text": "नमस्ते, आप कैसे हैं?", "lang": "hi-IN"})
Q("IND", "geography", "mcq", 3, ("Which mountain range forms India's northern border?", "Quale catena montuosa forma il confine settentrionale dell'India?", "أي سلسلة جبلية تشكّل الحدود الشمالية للهند؟"),
  [("Andes", "Ande", "الأنديز"), ("Himalayas", "Himalaya", "الهيمالايا"), ("Urals", "Urali", "الأورال"), ("Atlas", "Atlante", "الأطلس")], 1,
  ("The Himalayas hold the world's highest peaks.", "L'Himalaya ospita le vette più alte del mondo.", "تضم الهيمالايا أعلى قمم العالم."))

# ---------------------------------------------------------------- Mexico
Q("MEX", "geography", "mcq", 1, ("What is the capital of Mexico?", "Qual è la capitale del Messico?", "ما هي عاصمة المكسيك؟"),
  [("Guadalajara", "Guadalajara", "غوادالاخارا"), ("Mexico City", "Città del Messico", "مكسيكو سيتي"), ("Cancún", "Cancún", "كانكون"), ("Monterrey", "Monterrey", "مونتيري")], 1,
  ("Mexico City is built on the old Aztec capital Tenochtitlan.", "Città del Messico sorge sull'antica capitale azteca Tenochtitlan.", "بُنيت مكسيكو سيتي على عاصمة الأزتيك القديمة تينوتشتيتلان."))
Q("MEX", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Italy", "Italia", "إيطاليا"), ("Mexico", "Messico", "المكسيك"), ("Ireland", "Irlanda", "أيرلندا"), ("Hungary", "Ungheria", "المجر")], 1,
  ("Like Italy's colours, but with the eagle emblem in the centre.", "Colori come l'Italia, ma con l'aquila al centro.", "ألوان تشبه إيطاليا لكن مع شعار النسر في الوسط."),
  ("Look at the centre.", "Guarda il centro.", "انظر إلى الوسط."), {"kind": "flag", "id": "MEX"})
Q("MEX", "history", "mcq", 2, ("Chichén Itzá was built by which civilisation?", "Chichén Itzá fu costruita da quale civiltà?", "أي حضارة بنت تشيتشن إيتزا؟"),
  [("Maya", "Maya", "المايا"), ("Inca", "Inca", "الإنكا"), ("Roman", "Romana", "الرومانية"), ("Khmer", "Khmer", "الخمير")], 0,
  ("A major Maya city in Yucatán.", "Una grande città maya nello Yucatán.", "مدينة كبرى للمايا في يوكاتان."))
Q("MEX", "food", "mcq", 1, ("Which food is a folded or rolled tortilla with a filling?", "Quale cibo è una tortilla piegata o arrotolata con ripieno?", "أي طعام هو تورتيا مطوية أو ملفوفة بحشوة؟"),
  [("Taco", "Taco", "التاكو"), ("Pierogi", "Pierogi", "البيروغي"), ("Croissant", "Croissant", "الكرواسون"), ("Dumpling", "Raviolo cinese", "الزلابية")], 0,
  ("Tacos are a staple of Mexican street food.", "I tacos sono un pilastro del cibo di strada messicano.", "التاكو من أساسيات أكل الشارع المكسيكي."))
Q("MEX", "culture", "tf", 1, ("The Day of the Dead (Día de Muertos) celebrates and remembers loved ones.", "Il Giorno dei Morti (Día de Muertos) celebra e ricorda i propri cari.", "يحتفي يوم الموتى (ديا دي مويرتوس) بذكرى الأحبة."), None, 0,
  ("Families build colourful altars (ofrendas).", "Le famiglie preparano altari colorati (ofrendas).", "تبني العائلات مذابح ملونة (أوفريندا)."))
Q("MEX", "culture", "mcq", 2, ("Which music features violins, trumpets and guitars in wide hats?", "Quale musica ha violini, trombe e chitarre con grandi cappelli?", "أي موسيقى تضم الكمان والأبواق والغيتار بقبعات عريضة؟"),
  [("Mariachi", "Mariachi", "المارياتشي"), ("Fado", "Fado", "الفادو"), ("Tango", "Tango", "التانغو"), ("Reggae", "Reggae", "الريغي")], 0,
  ("Mariachi is UNESCO intangible heritage.", "Il mariachi è patrimonio immateriale UNESCO.", "المارياتشي تراث غير مادي لدى اليونسكو."))
Q("MEX", "culture", "audio", 2, ("Listen: which language is this?", "Ascolta: che lingua è?", "استمع: ما هذه اللغة؟"),
  [("Portuguese", "Portoghese", "البرتغالية"), ("Spanish", "Spagnolo", "الإسبانية"), ("Italian", "Italiano", "الإيطالية"), ("Catalan", "Catalano", "الكتالونية")], 1,
  ("\"¡Buenos días, amigo!\" is Spanish, Mexico's main language.", "\"¡Buenos días, amigo!\" è spagnolo, lingua principale del Messico.", "\"بوينوس دياس أميغو\" بالإسبانية، لغة المكسيك الرئيسية."), media={"kind": "speech", "text": "¡Buenos días, amigo!", "lang": "es-MX"})
Q("MEX", "geography", "mcq", 3, ("Which active volcano near Mexico City is nicknamed \"El Popo\"?", "Quale vulcano attivo vicino a Città del Messico è soprannominato \"El Popo\"?", "أي بركان نشط قرب مكسيكو سيتي يُلقّب بـ\"إل بوبو\"؟"),
  [("Popocatépetl", "Popocatépetl", "بوبوكاتيبيتل"), ("Cotopaxi", "Cotopaxi", "كوتوباكسي"), ("Etna", "Etna", "إتنا"), ("Krakatoa", "Krakatoa", "كراكاتوا")], 0,
  ("Popocatépetl rises to about 5,400 m.", "Il Popocatépetl arriva a circa 5.400 m.", "يرتفع بوبوكاتيبيتل نحو 5400 م."))

# ---------------------------------------------------------------- Argentina
Q("ARG", "geography", "mcq", 1, ("What is the capital of Argentina?", "Qual è la capitale dell'Argentina?", "ما هي عاصمة الأرجنتين؟"),
  [("Córdoba", "Córdoba", "قرطبة"), ("Buenos Aires", "Buenos Aires", "بوينس آيرس"), ("Rosario", "Rosario", "روساريو"), ("Mendoza", "Mendoza", "مندوزا")], 1,
  ("Buenos Aires lies on the Río de la Plata.", "Buenos Aires si trova sul Río de la Plata.", "تقع بوينس آيرس على نهر لا بلاتا."))
Q("ARG", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Uruguay", "Uruguay", "الأوروغواي"), ("Argentina", "Argentina", "الأرجنتين"), ("Greece", "Grecia", "اليونان"), ("Honduras", "Honduras", "هندوراس")], 1,
  ("Light blue and white bands with the golden Sun of May.", "Bande celeste e bianca con il Sole di Maggio dorato.", "شرائط سماوية وبيضاء مع شمس مايو الذهبية."), media={"kind": "flag", "id": "ARG"})
Q("ARG", "geography", "mcq", 2, ("Aconcagua, in Argentina, is the highest mountain of…", "L'Aconcagua, in Argentina, è la montagna più alta…", "أكونكاغوا في الأرجنتين هو أعلى جبل في…"),
  [("Europe", "d'Europa", "أوروبا"), ("the Americas", "delle Americhe", "الأمريكتين"), ("Africa", "dell'Africa", "إفريقيا"), ("the world", "del mondo", "العالم")], 1,
  ("Aconcagua reaches about 6,960 m.", "L'Aconcagua raggiunge circa 6.960 m.", "يبلغ ارتفاع أكونكاغوا نحو 6960 م."))
Q("ARG", "culture", "mcq", 1, ("Which dance was born in Buenos Aires?", "Quale danza è nata a Buenos Aires?", "أي رقصة وُلدت في بوينس آيرس؟"),
  [("Tango", "Tango", "التانغو"), ("Salsa", "Salsa", "السالسا"), ("Waltz", "Valzer", "الفالس"), ("Samba", "Samba", "السامبا")], 0,
  ("Tango emerged in the late 19th century.", "Il tango nacque alla fine dell'Ottocento.", "ظهر التانغو في أواخر القرن التاسع عشر."))
Q("ARG", "food", "tf", 1, ("Asado is an Argentine barbecue tradition.", "L'asado è una tradizione argentina di carne alla brace.", "الأسادو تقليد أرجنتيني للشواء."), None, 0,
  ("Often shared on Sundays with family.", "Spesso condiviso la domenica in famiglia.", "يُتشارك غالبًا أيام الأحد مع العائلة."))
Q("ARG", "geography", "mcq", 2, ("Which spectacular waterfalls lie on the Argentina–Brazil border?", "Quali spettacolari cascate si trovano al confine tra Argentina e Brasile?", "أي شلالات مذهلة تقع على الحدود بين الأرجنتين والبرازيل؟"),
  [("Niagara Falls", "Cascate del Niagara", "شلالات نياغارا"), ("Iguazú Falls", "Cascate dell'Iguazú", "شلالات إغوازو"), ("Victoria Falls", "Cascate Vittoria", "شلالات فيكتوريا"), ("Angel Falls", "Salto Angel", "شلالات أنخيل")], 1,
  ("Iguazú is made of about 275 drops.", "L'Iguazú conta circa 275 salti.", "تتكون إغوازو من نحو 275 شلالًا."))
Q("ARG", "culture", "mcq", 3, ("What is the traditional shared herbal drink of Argentina?", "Qual è la bevanda tradizionale condivisa dell'Argentina?", "ما هو المشروب العشبي التقليدي الذي يتشاركه الأرجنتينيون؟"),
  [("Mate", "Mate", "المتة"), ("Matcha", "Matcha", "الماتشا"), ("Chai", "Chai", "الشاي الهندي"), ("Kvass", "Kvas", "الكفاس")], 0,
  ("Mate is sipped through a metal straw called a bombilla.", "Il mate si beve con una cannuccia metallica, la bombilla.", "تُشرب المتة بمصّاصة معدنية تسمى بومبيا."))
Q("ARG", "geography", "order", 3, ("Order these by height, lowest first.", "Ordina per altezza, dal più basso.", "رتّب حسب الارتفاع، من الأدنى."),
  [("Mont Blanc", "Monte Bianco", "مون بلان"), ("Kilimanjaro", "Kilimangiaro", "كليمنجارو"), ("Aconcagua", "Aconcagua", "أكونكاغوا")], 0,
  ("~4,800 m, ~5,900 m, ~6,960 m.", "~4.800 m, ~5.900 m, ~6.960 m.", "نحو 4800 م، 5900 م، 6960 م."))

# ---------------------------------------------------------------- Morocco
Q("MAR", "geography", "mcq", 1, ("What is the capital of Morocco?", "Qual è la capitale del Marocco?", "ما هي عاصمة المغرب؟"),
  [("Casablanca", "Casablanca", "الدار البيضاء"), ("Marrakesh", "Marrakech", "مراكش"), ("Rabat", "Rabat", "الرباط"), ("Fes", "Fès", "فاس")], 2,
  ("Rabat is the capital; Casablanca is the largest city.", "Rabat è la capitale; Casablanca è la città più grande.", "الرباط هي العاصمة، والدار البيضاء أكبر مدينة."), ("Not the biggest city.", "Non la città più grande.", "ليست أكبر مدينة."))
Q("MAR", "geography", "photo", 1, ("Which flag is this?", "Di chi è questa bandiera?", "لمن هذا العلم؟"),
  [("Morocco", "Marocco", "المغرب"), ("Vietnam", "Vietnam", "فيتنام"), ("Turkey", "Turchia", "تركيا"), ("China", "Cina", "الصين")], 0,
  ("Red field with a green interlaced five-pointed star.", "Campo rosso con una stella verde a cinque punte intrecciata.", "أرضية حمراء ونجمة خماسية خضراء متشابكة."), media={"kind": "flag", "id": "MAR"})
Q("MAR", "food", "mcq", 1, ("Which slow-cooked dish is named after its conical clay pot?", "Quale piatto cotto lentamente prende il nome dalla sua pentola conica di terracotta?", "أي طبق يُطهى ببطء ويحمل اسم قدره الفخاري المخروطي؟"),
  [("Tagine", "Tajine", "الطاجين"), ("Risotto", "Risotto", "الريزوتو"), ("Ramen", "Ramen", "الرامن"), ("Goulash", "Gulasch", "الغولاش")], 0,
  ("The tagine pot keeps steam inside the dish.", "La pentola tajine trattiene il vapore nel piatto.", "يحفظ قدر الطاجين البخار داخل الطبق."))
Q("MAR", "geography", "mcq", 2, ("Which mountain range crosses Morocco?", "Quale catena montuosa attraversa il Marocco?", "أي سلسلة جبلية تعبر المغرب؟"),
  [("Atlas", "Atlante", "الأطلس"), ("Alps", "Alpi", "الألب"), ("Andes", "Ande", "الأنديز"), ("Pyrenees", "Pirenei", "البرانس")], 0,
  ("Toubkal, in the High Atlas, is about 4,167 m.", "Il Toubkal, nell'Alto Atlante, è alto circa 4.167 m.", "يبلغ ارتفاع توبقال في الأطلس الكبير نحو 4167 م."))
Q("MAR", "culture", "tf", 1, ("Zellige is a Moroccan art of geometric mosaic tiles.", "Lo zellige è un'arte marocchina di mosaici geometrici.", "الزليج فن مغربي للفسيفساء الهندسية."), None, 0,
  ("Each piece is cut by hand.", "Ogni tessera è tagliata a mano.", "كل قطعة تُقطع يدويًا."))
Q("MAR", "geography", "mcq", 2, ("Which strait separates Morocco from Spain?", "Quale stretto separa il Marocco dalla Spagna?", "أي مضيق يفصل المغرب عن إسبانيا؟"),
  [("Strait of Gibraltar", "Stretto di Gibilterra", "مضيق جبل طارق"), ("Bosphorus", "Bosforo", "البوسفور"), ("Strait of Hormuz", "Stretto di Hormuz", "مضيق هرمز"), ("Bering Strait", "Stretto di Bering", "مضيق بيرينغ")], 0,
  ("Only about 14 km wide at its narrowest.", "Largo solo circa 14 km nel punto più stretto.", "عرضه نحو 14 كم فقط في أضيق نقطة."))
Q("MAR", "culture", "audio", 2, ("Listen: which language is this?", "Ascolta: che lingua è?", "استمع: ما هذه اللغة؟"),
  [("Arabic", "Arabo", "العربية"), ("Hindi", "Hindi", "الهندية"), ("Russian", "Russo", "الروسية"), ("Portuguese", "Portoghese", "البرتغالية")], 0,
  ("\"Marhaba\" means welcome in Arabic; Amazigh is also official in Morocco.", "\"Marhaba\" significa benvenuto in arabo; in Marocco è ufficiale anche l'amazigh.", "\"مرحبا\" بالعربية، والأمازيغية أيضًا لغة رسمية في المغرب."), media={"kind": "speech", "text": "مرحبا بكم", "lang": "ar-MA"})
Q("MAR", "history", "mcq", 3, ("Al-Qarawiyyin in Fes is often cited as the oldest existing…", "Al-Qarawiyyin a Fès è spesso citata come la più antica…", "تُذكر جامعة القرويين في فاس غالبًا بوصفها أقدم…"),
  [("university", "università esistente", "جامعة قائمة"), ("lighthouse", "faro esistente", "منارة قائمة"), ("bridge", "ponte esistente", "جسر قائم"), ("stadium", "stadio esistente", "ملعب قائم")], 0,
  ("Founded in 859 by Fatima al-Fihri.", "Fondata nell'859 da Fatima al-Fihri.", "أسستها فاطمة الفهرية عام 859."))


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(root, "shared", "questions.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"questions": QUESTIONS}, f, ensure_ascii=False, indent=1)
    print(f"{len(QUESTIONS)} questions -> {out}")


if __name__ == "__main__":
    main()
