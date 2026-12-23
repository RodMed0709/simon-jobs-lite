/**
 * Words of French, German, Portuguese and Italian for the concepts of lexicon.ts. Only read in a text in that
 * language: "chef" is a cook in Spanish and English, and whoever is in charge in French. A word that may be
 * translated in several ways sits in several concepts, like "manager" does in English.
 */

import type { Lang } from "../cv/schema";

export type NewLang = Exclude<Lang, "es" | "en">;
const order: NewLang[] = ["fr", "de", "pt", "it"];

/** concept: French | German | Portuguese | Italian */
const table: Record<string, string> = {
  gerente: "gerant gerante responsable directeur directrice | leiter geschaftsfuhrer | gerente | responsabile gestore direttore direttrice",
  jefe: "chef cheffe responsable | leiter chef chefin | chefe | capo responsabile",
  encargado: "responsable | leiter verantwortlicher verantwortliche | encarregado responsavel | responsabile incaricato",
  director: "directeur directrice | direktor direktorin leiter geschaftsfuhrer | diretor diretora | direttore direttrice",
  lider: "chef cheffe leader responsable | leiter leader | lider | leader capo responsabile",
  supervisor: "superviseur superviseuse | supervisor aufseher | supervisor | supervisore",
  coordinador: "coordinateur coordinatrice coordonnateur coordonnatrice | koordinator koordinatorin | coordenador coordenadora | coordinatore coordinatrice",
  senior: "senior | senior | senior pleno | senior",
  junior: "junior | junior | junior | junior",
  presidente: "president presidente | prasident prasidentin vorsitzender vorsitzende | presidente | presidente",
  vicepresidente: "vice-president | vizeprasident | vice-presidente | vicepresidente",
  socio: "associe associee | partner partnerin gesellschafter | socio | socio",
  fundador: "fondateur fondatrice cofondateur cofondatrice | grunder grunderin mitgrunder mitgrunderin | fundador cofundador | fondatore fondatrice cofondatore",
  dueno: "proprietaire | inhaber inhaberin eigentumer | proprietario dono | proprietario titolare",
  auxiliar: "assistant assistante auxiliaire employe employee aide | helfer helferin assistent assistentin hilfskraft | auxiliar assistente | assistente addetto ausiliario",
  asistente: "assistant assistante | assistent assistentin | assistente | assistente",
  ayudante: "aide assistant | helfer helferin aushilfe hilfskraft | ajudante | aiutante aiuto",
  empleado: "employe employee agent | angestellter angestellte mitarbeiter mitarbeiterin sachbearbeiter sachbearbeiterin kaufmann kauffrau | funcionario empregado | impiegato addetto dipendente",
  becario: "stagiaire stage apprenti apprentie alternant alternante | praktikant praktikantin praktikum werkstudent werkstudentin trainee azubi auszubildender auszubildende volontar | estagiario estagiaria estagio trainee aprendiz | stagista tirocinante tirocinio stage apprendista",
  analista: "analyste | analyst analystin | analista | analista",
  especialista: "specialiste expert experte | spezialist spezialistin fachkraft experte expertin | especialista | specialista esperto",
  consultor: "consultant consultante conseiller conseillere | berater beraterin | consultor assessor | consulente",
  ejecutivo: "cadre | executive | executivo | executive",
  representante: "representant representante | vertreter vertreterin reprasentant | representante | rappresentante",
  administrador: "administrateur administratrice gestionnaire | administrator administratorin verwalter verwalterin | administrador | amministratore gestore",
  ingeniero: "ingenieur ingenieure | ingenieur ingenieurin | engenheiro | ingegnere ingegnera",
  desarrollador: "developpeur developpeuse programmeur programmeuse | entwickler entwicklerin programmierer programmiererin | desenvolvedor programador | sviluppatore sviluppatrice programmatore programmatrice",
  arquitecto: "architecte | architekt architektin | arquiteto | architetto",
  disenador: "designer concepteur conceptrice graphiste | designer designerin gestalter gestalterin grafiker grafikerin | designer projetista | designer progettista grafico",
  cientifico: "scientifique | wissenschaftler wissenschaftlerin scientist | cientista | scienziato",
  investigador: "chercheur chercheuse | forscher forscherin | pesquisador | ricercatore ricercatrice",
  contador: "comptable | buchhalter buchhalterin | contador | contabile ragioniere commercialista",
  abogado: "avocat avocate juriste | anwalt anwaltin rechtsanwalt rechtsanwaltin jurist juristin | advogado | avvocato",
  medico: "medecin docteur | arzt arztin | medico | medico dottore",
  enfermero: "infirmier infirmiere | krankenpfleger krankenpflegerin krankenschwester pflegefachkraft pfleger pflegerin | enfermeiro enfermeira | infermiere infermiera",
  profesor: "professeur enseignant enseignante formateur formatrice | lehrer lehrerin dozent dozentin professor professorin lehrkraft | professor instrutor | insegnante professore professoressa docente",
  tecnico: "technicien technicienne technique | techniker technikerin technisch technische | tecnico | tecnico",
  vendedor: "vendeur vendeuse commercial commerciale | verkaufer verkauferin | vendedor | venditore venditrice commesso commessa",
  cajero: "caissier caissiere | kassierer kassiererin | caixa operador | cassiere cassiera",
  mesero: "serveur serveuse | kellner kellnerin | garcom garconete | cameriere cameriera",
  cocinero: "cuisinier cuisiniere commis | koch kochin | cozinheiro | cuoco cuoca",
  chofer: "chauffeur conducteur conductrice | fahrer fahrerin | motorista condutor | autista conducente",
  repartidor: "livreur livreuse | zusteller kurier lieferant fahrer | entregador | fattorino corriere",
  recepcionista: "receptionniste | rezeptionist rezeptionistin empfangskraft | recepcionista | receptionist",
  secretaria: "secretaire | sekretar sekretarin | secretaria secretario | segretario segretaria",
  almacenista: "magasinier magasiniere preparateur | lagerist lageristin lagerarbeiter | almoxarife estoquista | magazziniere",
  obrero: "ouvrier ouvriere | arbeiter arbeiterin | operario | operaio operaia",
  operador: "operateur operatrice | bediener operator maschinenfuhrer | operador | operatore operatrice",
  guardia: "gardien gardienne vigile | wachmann wachter | vigilante guarda | guardia vigilante",
  electricista: "electricien electricienne | elektriker elektrikerin | eletricista | elettricista",
  plomero: "plombier | klempner installateur | encanador | idraulico",
  carpintero: "menuisier charpentier | tischler schreiner | carpinteiro marceneiro | falegname",
  albanil: "macon | maurer | pedreiro | muratore",
  mecanico: "mecanicien mecanicienne mecanique | mechaniker mechanikerin | mecanico | meccanico",
  limpieza: "nettoyage menage | reinigung reinigungskraft putzkraft | limpeza | pulizia pulizie",
  ninera: "nounou nourrice | kindermadchen babysitter | baba | babysitter tata",
  cuidador: "aidant soignant soignante | betreuer betreuerin | cuidador | badante",
  panadero: "boulanger boulangere | backer backerin | padeiro | panettiere fornaio",
  psicologo: "psychologue | psychologe psychologin | psicologo | psicologo",
  farmaceutico: "pharmacien pharmacienne | apotheker apothekerin | farmaceutico | farmacista",
  dentista: "dentiste | zahnarzt zahnarztin | dentista | dentista",
  traductor: "traducteur traductrice | ubersetzer ubersetzerin | tradutor | traduttore traduttrice",
  periodista: "journaliste | journalist journalistin | jornalista | giornalista",
  escritor: "redacteur redactrice ecrivain | redakteur redakteurin autor autorin texter | redator escritor | redattore redattrice scrittore",
  editor: "editeur editrice | lektor lektorin herausgeber | editor | editore",
  fotografo: "photographe | fotograf fotografin | fotografo | fotografo",
  reclutador: "recruteur recruteuse | recruiter recruiterin personalreferent | recrutador | selezionatore recruiter",
  comprador: "acheteur acheteuse | einkaufer einkauferin | comprador | buyer",
  voluntario: "benevole volontaire | freiwilliger freiwillige ehrenamtlich ehrenamtliche | voluntario | volontario",
  freelance: "independant independante freelance | freiberuflich freiberufler selbststandig selbstandig freelancer | autonomo freelancer | freelance",
  ventas: "vente ventes commercial commerciale | vertrieb verkauf | vendas venda | vendite vendita commerciale",
  compras: "achat achats | einkauf beschaffung | compras | acquisti",
  mercadotecnia: "marketing | marketing | marketing | marketing",
  contabilidad: "comptabilite | buchhaltung rechnungswesen | contabilidade | contabilita ragioneria",
  finanzas: "finance finances financier financiere | finanzen finanz | financas financeiro | finanza finanziario",
  administracion: "administration administratif administrative gestion | verwaltung administration verwaltungs buro betriebswirtschaft | administracao administrativo gestao | amministrazione amministrativo gestione",
  negocios: "affaires entreprise entreprises | wirtschaft business betriebswirtschaft | negocios empresas | affari aziendale",
  comercio: "commerce | handel | comercio comercial | commercio commerciale",
  proyecto: "projet | projekt | projeto | progetto",
  producto: "produit | produkt | produto | prodotto",
  datos: "donnees data | daten data | dados data | dati data",
  sistemas: "systeme | system | sistema | sistema",
  computo: "informatique | informatik edv it | informatica computacao ti | informatica",
  redes: "reseau reseaux | netzwerk netz | redes rede | rete reti",
  desarrollo: "developpement | entwicklung | desenvolvimento | sviluppo",
  diseno: "design conception graphisme | design gestaltung | design desenho | design progettazione",
  investigacion: "recherche | forschung | pesquisa | ricerca",
  ingenieria: "ingenierie | ingenieurwesen ingenieurwissenschaften technik | engenharia | ingegneria",
  calidad: "qualite | qualitat | qualidade | qualita",
  produccion: "production fabrication | produktion fertigung | producao | produzione",
  mantenimiento: "maintenance entretien | wartung instandhaltung | manutencao | manutenzione",
  almacen: "entrepot magasin stock | lager | armazem almoxarifado estoque deposito | magazzino",
  tienda: "magasin boutique | laden geschaft filiale | loja | negozio",
  sucursal: "succursale agence | filiale niederlassung | filial agencia | filiale",
  turno: "poste equipe | schicht | turno | turno",
  cocina: "cuisine | kuche | cozinha | cucina",
  restaurante: "restaurant | restaurant | restaurante | ristorante",
  cuenta: "compte comptes | konto kunden | conta contas | conto clienti",
  clave: "cles cle | schlussel key | chave | chiave",
  cliente: "client clients clientele | kunde kunden | cliente | cliente clienti",
  equipo: "equipe | team | equipe time | squadra team gruppo",
  oficina: "bureau | buro | escritorio | ufficio",
  planta: "usine | werk | fabrica planta | stabilimento",
  suministro: "approvisionnement logistique | versorgung beschaffung | suprimentos | approvvigionamento",
  seguridad: "securite surete | sicherheit | seguranca | sicurezza",
  salud: "sante | gesundheit | saude | salute sanita",
  enfermeria: "infirmier soins | krankenpflege pflege | enfermagem | infermieristica",
  medicina: "medecine medical medicale | medizin medizinisch | medicina | medicina",
  derecho: "droit | recht rechtswissenschaft rechtswissenschaften jura | direito | giurisprudenza diritto",
  legal: "juridique | rechtlich | juridico | legale",
  psicologia: "psychologie | psychologie | psicologia | psicologia",
  educacion: "education pedagogie | bildung erziehung padagogik | educacao pedagogia | istruzione educazione pedagogia",
  economia: "economie | wirtschaftswissenschaften volkswirtschaft volkswirtschaftslehre wirtschaft | economia | economia",
  comunicacion: "communication | kommunikation | comunicacao | comunicazione",
  matematicas: "mathematiques | mathematik | matematica | matematica",
  fisica: "physique | physik | fisica | fisica",
  quimica: "chimie chimique | chemie | quimica | chimica",
  biologia: "biologie | biologie | biologia | biologia",
  estadistica: "statistique statistiques | statistik | estatistica | statistica",
  ciencia: "science sciences | wissenschaft | ciencia ciencias | scienza scienze",
  artes: "art arts | kunst | arte artes | arte arti",
  letras: "lettres litterature | literatur germanistik | letras | lettere letteratura",
  historia: "histoire | geschichte | historia | storia",
  arquitectura: "architecture | architektur | arquitetura | architettura",
  turismo: "tourisme | tourismus | turismo | turismo",
  industrial: "industriel industrielle | industrie wirtschaftsingenieurwesen | industrial | industriale",
  electrico: "electrique electronique | elektrotechnik elektronik elektrisch | eletrica eletronica eletrico | elettrico elettronica",
  ambiental: "environnement environnemental | umwelt | ambiental | ambientale",
  internacional: "international internationale | international internationale | internacional | internazionale",
  impuestos: "fiscal fiscalite impots | steuer steuern | fiscal impostos | fiscale imposte",
  nomina: "paie | lohn gehaltsabrechnung lohnbuchhaltung | folha | paghe",
  auditoria: "audit | revision prufung audit | auditoria | revisione audit",
  inventario: "inventaire | inventur bestand | inventario estoque | inventario",
  nube: "cloud | cloud | nuvem | cloud",
  universidad: "universite | universitat uni hochschule | universidade | universita",
  instituto: "institut | institut | instituto | istituto",
  escuela: "ecole | schule | escola | scuola",
  colegio: "college lycee | gymnasium | colegio | collegio liceo",
  banco: "banque | bank | banco | banca",
  hospital: "hopital | krankenhaus klinik | hospital | ospedale",
  regional: "regional regionale | regional | regional | regionale",
};

/** Several words that mean one thing, and the diplomas of each country. They run before the common ones. */
export const morePhrases: Record<NewLang, [RegExp, string][]> = {
  fr: [
    [/\b(?:ressources humaines|drh|rh)\b/g, "qhr"],
    [/\b(?:service|relation|support|conseil) clients?(?:ele)?\b/g, "qcustomerservice"],
    [/\bchef de cuisine\b/g, "chef cuisine"],
    [/\b(?:doctorat|these)\b/g, "qphd"],
    [/\b(?:master|mastere|maitrise)(?: \d)?\b/g, "qmaster"],
    [/\b(?:licence|bachelor)\b/g, "qbachelor"],
    [/\b(?:bts|dut|but)\b/g, "qassociate"],
    [/\b(?:baccalaureat|bac)\b(?! \d)/g, "qhighschool"],
  ],
  de: [
    [/\b(?:personalwesen|personalabteilung|hr)\b/g, "qhr"],
    [/\b(?:kundenservice|kundendienst|kundenbetreuung|kundensupport|kundenberatung)\b/g, "qcustomerservice"],
    [/\b(?:promotion|doktor|doktorat|dr)\b/g, "qphd"],
    [/\b(?:master|magister|diplom)\b/g, "qmaster"],
    [/\bbachelor\b/g, "qbachelor"],
    [/\b(?:abitur|fachabitur|matura|hochschulreife|allgemeine hochschulreife)\b/g, "qhighschool"],
  ],
  pt: [
    [/\b(?:atendimento ao clientes?|atendimento a clientes|servico ao cliente|suporte ao cliente)\b/g, "qcustomerservice"],
    [/\b(?:doutorado|doutoramento)\b/g, "qphd"],
    [/\b(?:mestrado|mestre)\b/g, "qmaster"],
    [/\b(?:bacharelado|bacharel|graduacao|licenciatura)\b/g, "qbachelor"],
    [/\b(?:tecnologo)\b/g, "qassociate"],
    [/\bensino medio\b/g, "qhighschool"],
  ],
  it: [
    [/\b(?:risorse umane|hr)\b/g, "qhr"],
    [/\b(?:assistenza (?:ai )?clienti|servizio clienti)\b/g, "qcustomerservice"],
    [/\b(?:dottorato(?: di ricerca)?)\b/g, "qphd"],
    [/\b(?:laurea (?:magistrale|specialistica)|master)\b/g, "qmaster"],
    [/\blaurea(?: triennale)?\b/g, "qbachelor"],
    [/\b(?:diploma(?: di maturita)?|maturita)\b/g, "qhighschool"],
  ],
};

export const moreIgnored: Record<NewLang, Set<string>> = {
  fr: new Set("de du des d la le les l en et au aux a un une pour dans par sur diplome titulaire".split(" ")),
  de: new Set("der die das den dem des und fur im in am an von vom mit bei zum zur m w d studium abschluss".split(" ")),
  pt: new Set("de do da dos das e em no na nos nas a o os as para com por um uma curso titulo".split(" ")),
  it: new Set("di del della dei delle degli d e in nel nella a al alla per con il lo la i gli le l un una titolo".split(" ")),
};

const byWord = Object.fromEntries(order.map((lang) => [lang, new Map<string, string[]>()])) as Record<NewLang, Map<string, string[]>>;
for (const [concept, row] of Object.entries(table)) {
  row.split("|").forEach((cell, i) => {
    for (const word of cell.trim().split(" ")) {
      const known = byWord[order[i]];
      for (const form of [word, ending(word)]) if (!known.get(form)?.includes(concept)) known.set(form, [...(known.get(form) ?? []), concept]);
    }
  });
}

/** Without the mark of plural, gender or case. */
function ending(word: string): string {
  return word.length > 5 ? word.replace(/(?:innen|in|en|es|e|s|n|o|a|i)$/, "") : word;
}

/** The concepts a word stands for in one language, or nothing. */
export const conceptsIn = (lang: NewLang, word: string): string[] | undefined => byWord[lang].get(word) ?? byWord[lang].get(ending(word));

/** "Vertriebsleiter" is "Vertrieb" and "Leiter". Only cut where the end is a word we know; the longest one wins. */
export function splitCompound(word: string): string[] {
  if (byWord.de.has(word)) return [word];
  for (let cut = 4; cut <= word.length - 4; cut++) {
    if (!byWord.de.has(word.slice(cut))) continue;
    const head = word.slice(0, cut);
    const root = [head, head.replace(/(?:s|n|en|es)$/, "")].find((part) => conceptsIn("de", part));
    return [...(root ? [root] : splitCompound(head)), word.slice(cut)];
  }
  return [word];
}
