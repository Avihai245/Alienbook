// The Disclosure Tracker: every government program, agency, inquiry, hearing, law and release on UFOs and UAP that we
// could source, worldwide. Each row links the page it rests on (an official page where one could be read; otherwise a
// reputable secondary page, with the official address alongside). Researched and checked on the date below; rows we
// could not source were left out rather than guessed.
export type TrackerType = "program" | "agency" | "inquiry" | "hearing" | "law" | "release";
export type TrackerStatus = "active" | "closed" | "unknown";
export type TrackerRow = { country: string; name: string; type: TrackerType; start: string | null; end: string | null; status: TrackerStatus; summary: string; url: string; official?: string; dateNote?: string };

export const TRACKER_REVIEWED = "2026-12-24";

export const TRACKER: TrackerRow[] = [
 {
  "country": "United States",
  "name": "Project Sign (US Air Force)",
  "type": "program",
  "start": "1947-12",
  "end": "1949-02",
  "status": "closed",
  "summary": "The Air Force's first UFO study, at Wright-Patterson, evaluated 243 sightings and reported in February 1949 that the evidence could neither prove nor disprove the objects.",
  "url": "https://www.archives.gov/news/articles/project-blue-book-50th-anniversary"
 },
 {
  "country": "United States",
  "name": "Project Grudge (US Air Force)",
  "type": "program",
  "start": "1949-02",
  "end": "1949-08",
  "status": "closed",
  "summary": "A scaled-down successor to Sign that reviewed 244 reports and concluded they were misread natural phenomena, aircraft, fabrications or hoaxes.",
  "url": "https://www.archives.gov/news/articles/project-blue-book-50th-anniversary"
 },
 {
  "country": "United States",
  "name": "Project Blue Book (US Air Force)",
  "type": "program",
  "start": "1952-03",
  "end": "1970-01",
  "status": "closed",
  "summary": "Logged 12,618 sightings reported from 1947 to 1969, left 701 unidentified, and was terminated on 17 December 1969 after the University of Colorado study and its National Academy of Sciences review.",
  "url": "https://www.archives.gov/research/military/air-force/ufos"
 },
 {
  "country": "United States",
  "name": "Robertson Panel (CIA Scientific Advisory Panel on UFOs)",
  "type": "inquiry",
  "start": "1953-01",
  "end": "1953-01",
  "status": "closed",
  "summary": "A panel of non-military scientists convened by the CIA's Office of Scientific Intelligence found no direct threat in UFO reports and urged public education to debunk them; the report was not released until 1975.",
  "url": "https://www.history.com/articles/ufo-sightings-cia-robertson-condon",
  "official": "https://www.cia.gov/readingroom/document/cia-rdp81r00560r000100030021-6"
 },
 {
  "country": "United States",
  "name": "House Armed Services Committee hearing on unidentified flying objects",
  "type": "hearing",
  "start": "1966-04",
  "end": "1966-04",
  "status": "closed",
  "summary": "Heard Air Force Secretary Harold Brown on how the service handled UFO reports, the same year the Air Force commissioned the University of Colorado study.",
  "url": "https://www.govinfo.gov/app/details/CHRG-89hhrg50066O"
 },
 {
  "country": "United States",
  "name": "University of Colorado UFO Project (Condon Committee)",
  "type": "inquiry",
  "start": "1966",
  "end": "1968",
  "status": "closed",
  "summary": "An Air Force-funded scientific study directed by physicist Edward Condon whose report, 'Scientific Study of Unidentified Flying Objects', judged that further UFO study was unlikely to advance science.",
  "url": "https://ntrl.ntis.gov/NTRL/dashboard/searchResults/titleDetail/AD680975.xhtml"
 },
 {
  "country": "United States",
  "name": "House Committee on Science and Astronautics Symposium on UFOs",
  "type": "hearing",
  "start": "1968-07",
  "end": "1968-07",
  "status": "closed",
  "summary": "A one-day congressional symposium on 29 July 1968 that took testimony from scientists on the UFO question.",
  "url": "https://www.govinfo.gov/app/details/CHRG-90hhrg97818"
 },
 {
  "country": "United States",
  "name": "National Academy of Sciences review of the Colorado report",
  "type": "release",
  "start": "1968-11",
  "end": "1969-01",
  "status": "closed",
  "summary": "An NAS panel found the Colorado study a credible scientific effort and agreed that general UFO study was not a promising route to new knowledge, calling extraterrestrial visits the least likely explanation.",
  "url": "https://www.esd.whs.mil/Portals/54/Documents/FOID/Reading%20Room/UFOsandUAPs/nas_re1.pdf"
 },
 {
  "country": "United States",
  "name": "AAWSAP / AATIP (Defense Intelligence Agency)",
  "type": "program",
  "start": "2008-09",
  "end": "2012",
  "status": "closed",
  "summary": "A DIA contract with Bigelow Aerospace Advanced Space Studies, funded by a $10 million 2008 earmark, to study future advanced aerospace threats; DIA papers call AATIP its unclassified nickname.",
  "url": "https://www.dia.mil/FOIA/FOIA-Electronic-Reading-Room/FileId/170015",
  "dateNote": "2012 end is the Pentagon's stated end of AATIP (reported widely in 2017); the DIA records fetched show contract funding into FY2010."
 },
 {
  "country": "United States",
  "name": "Release of three Navy UAP videos (FLIR1, GIMBAL, GOFAST)",
  "type": "release",
  "start": "2020-04",
  "end": "2020-04",
  "status": "closed",
  "summary": "The Pentagon formally released three Navy infrared videos from 2004 and 2015 that had leaked earlier, saying it wanted to clear up public doubt that the footage was real.",
  "url": "https://www.cbsnews.com/news/pentagon-videos-unidentied-aerial-phenomena-ufo/"
 },
 {
  "country": "United States",
  "name": "Unidentified Aerial Phenomena Task Force (UAPTF)",
  "type": "program",
  "start": "2020-08",
  "end": "2022-07",
  "status": "closed",
  "summary": "A Navy-led Pentagon task force approved on 4 August 2020 to detect, analyse and catalogue UAP that could threaten US security; it was disestablished when AARO was created.",
  "url": "https://www.militarytimes.com/news/your-military/2020/08/14/pentagon-creates-ufo-task-force-to-see-if-unidentified-aerial-phenomena-pose-threat/",
  "official": "https://www.navy.mil/Press-Office/News-Stories/Article/2314280/establishment-of-unidentified-aerial-phenomena-task-force/"
 },
 {
  "country": "United States",
  "name": "ODNI Preliminary Assessment: Unidentified Aerial Phenomena",
  "type": "release",
  "start": "2021-06",
  "end": "2021-06",
  "status": "closed",
  "summary": "The first intelligence-community UAP report reviewed 144 government reports from 2004 to 2021, explained one as a balloon and set out five possible categories of explanation.",
  "url": "https://archive.dni.gov/files/ODNI/documents/assessments/Prelimary-Assessment-UAP-20210625.pdf"
 },
 {
  "country": "United States",
  "name": "Airborne Object Identification and Management Synchronization Group (AOIMSG)",
  "type": "program",
  "start": "2021-11",
  "end": "2022-07",
  "status": "closed",
  "summary": "A Pentagon group ordered on 23 November 2021 to coordinate the detection and attribution of airborne objects; its duties passed to AARO in July 2022.",
  "url": "https://media.defense.gov/2022/Jul/20/2003039074/-1/-1/1/ESTABLISHMENT-OF-THE-ALL-DOMAIN-ANOMALY-RESOLUTION-OFFICE.PDF"
 },
 {
  "country": "United States",
  "name": "All-domain Anomaly Resolution Office (AARO)",
  "type": "agency",
  "start": "2022-07",
  "end": null,
  "status": "active",
  "summary": "The Defense Department office, created under section 1683 of the FY2022 NDAA, that leads US government efforts to identify UAP using a scientific, data-driven approach.",
  "url": "https://www.aaro.mil/"
 },
 {
  "country": "United States",
  "name": "House Intelligence subcommittee open hearing on UAP",
  "type": "hearing",
  "start": "2022-05",
  "end": "2022-05",
  "status": "closed",
  "summary": "The House Intelligence counterterrorism subcommittee heard Under Secretary Ronald Moultrie and Deputy Director of Naval Intelligence Scott Bray in the first open congressional UAP hearing in about half a century.",
  "url": "https://www.congress.gov/117/meeting/house/114761/documents/HHRG-117-IG05-Transcript-20220517.pdf"
 },
 {
  "country": "United States",
  "name": "NASA UAP Independent Study",
  "type": "inquiry",
  "start": "2022-06",
  "end": "2023-09",
  "status": "closed",
  "summary": "NASA announced an independent study team on 9 June 2022, which published its final report with recommendations on 14 September 2023.",
  "url": "https://science.nasa.gov/uap/"
 },
 {
  "country": "United States",
  "name": "Senate Armed Services subcommittee hearing on AARO",
  "type": "hearing",
  "start": "2023-04",
  "end": "2023-04",
  "status": "closed",
  "summary": "The Emerging Threats and Capabilities subcommittee, chaired by Senator Kirsten Gillibrand, took testimony from AARO director Sean Kirkpatrick on the office's mission and budget.",
  "url": "https://armed-services.senate.gov/download/transcript-4-19-2023?download=1"
 },
 {
  "country": "United States",
  "name": "House Oversight hearing: UAP implications on national security, public safety and transparency",
  "type": "hearing",
  "start": "2023-07",
  "end": "2023-07",
  "status": "closed",
  "summary": "A House Oversight subcommittee heard sworn testimony from David Grusch, Ryan Graves and David Fravor on UAP encounters and alleged secrecy.",
  "url": "https://www.govinfo.gov/content/pkg/CHRG-118hhrg53022/html/CHRG-118hhrg53022.htm"
 },
 {
  "country": "United States",
  "name": "UAP records provisions of the FY2024 NDAA (cut-back UAP Disclosure Act)",
  "type": "law",
  "start": "2023-12",
  "end": null,
  "status": "active",
  "summary": "Sections 1841-1843 of the FY2024 defence law, the surviving part of the Schumer-Rounds UAP Disclosure Act, require the National Archives to gather and release government UAP records; the proposed review board was dropped.",
  "url": "https://www.democrats.senate.gov/newsroom/press-releases/majority-leader-schumer-and-republican-senator-mike-rounds-floor-colloquy-on-unidentified-anomalous-phenomena-provisions-in-the-ndaa-and-future-legislation-on-uaps"
 },
 {
  "country": "United States",
  "name": "National Archives UAP Records Collection (Record Group 615)",
  "type": "program",
  "start": "2024",
  "end": null,
  "status": "active",
  "summary": "NARA's collection of UAP records transferred by federal agencies under the FY2024 NDAA, published on a rolling basis through the National Archives Catalog.",
  "url": "https://www.archives.gov/research/topics/uaps",
  "dateNote": "Created under the FY2024 NDAA (Dec 2023); NARA does not give an opening date, 2024 is approximate."
 },
 {
  "country": "United States",
  "name": "AARO Historical Record Report, Volume 1",
  "type": "release",
  "start": "2024-03",
  "end": "2024-03",
  "status": "closed",
  "summary": "AARO's review of US government UAP investigations from 1945 to October 2023 found no evidence of extraterrestrial craft and attributed most sightings to ordinary objects.",
  "url": "https://www.npr.org/2024/03/08/1237100622/pentagon-ufo-report-no-evidence-alien-technology",
  "official": "https://www.aaro.mil/Portals/136/PDFs/AARO_Historical_Record_Report_Volume_1_2024.pdf"
 },
 {
  "country": "United States",
  "name": "House Oversight hearing: 'Unidentified Anomalous Phenomena: Exposing the Truth'",
  "type": "hearing",
  "start": "2024-11",
  "end": "2024-11",
  "status": "closed",
  "summary": "A joint House Oversight subcommittee hearing with Tim Gallaudet, Luis Elizondo, Michael Shellenberger and Michael Gold on secrecy and UAP research.",
  "url": "https://www.govinfo.gov/content/pkg/CHRG-118hhrg57440/html/CHRG-118hhrg57440.htm"
 },
 {
  "country": "United States",
  "name": "House Task Force on the Declassification of Federal Secrets: UAP hearing",
  "type": "hearing",
  "start": "2025-09",
  "end": "2025-09",
  "status": "closed",
  "summary": "Chaired by Representative Anna Paulina Luna, the task force heard military witnesses, journalist George Knapp and a government-oversight lawyer on UAP transparency and whistleblower protection.",
  "url": "https://www.govinfo.gov/content/pkg/CHRG-119hhrg61718/html/CHRG-119hhrg61718.htm"
 },
 {
  "country": "United States",
  "name": "UAP provisions of the FY2026 NDAA",
  "type": "law",
  "start": "2025-12",
  "end": null,
  "status": "active",
  "summary": "Three provisions require AARO to brief Congress on NORAD and Northern Command UAP intercepts since 2004, account for UAP classification guides and streamline agency reporting to AARO.",
  "url": "https://defensescoop.com/2025/12/10/uap-ufo-military-intercepts-north-america-fy-2026-ndaa/"
 },
 {
  "country": "United States",
  "name": "PURSUE: Presidential Unsealing and Reporting System for UAP Encounters",
  "type": "program",
  "start": "2026-05",
  "end": null,
  "status": "active",
  "summary": "Following a 19 February 2026 presidential directive, the Department of War opened war.gov/UFO on 8 May 2026 and has since posted declassified UAP files from several agencies in rolling tranches.",
  "url": "https://www.npr.org/2026/05/08/g-s1-121186/ufo-files-released-defense-department",
  "official": "https://www.war.gov/UFO/"
 },
 {
  "country": "United States",
  "name": "UAP Disclosure Act amendment to the FY2027 NDAA (House)",
  "type": "law",
  "start": "2026-07",
  "end": "2026-12",
  "status": "closed",
  "summary": "The House adopted Representative Eric Burlison's amendment for a permanent National Archives UAP collection, a Senate-confirmed review board with subpoena power and duties for contractors; the bill text released on 8 December 2026 left it out.",
  "url": "https://burlison.house.gov/media/press-releases/house-adopts-burlison-amendment-establishing-uap-disclosure-framework"
 },
 {
  "country": "France",
  "name": "GEPAN (CNES)",
  "type": "agency",
  "start": "1977",
  "end": "1988",
  "status": "closed",
  "summary": "The French space agency's first unit for studying unidentified aerospace phenomena, created in Toulouse in 1977.",
  "url": "https://cnes.fr/en/projects/geipan"
 },
 {
  "country": "France",
  "name": "SEPRA (CNES)",
  "type": "agency",
  "start": "1988",
  "end": "2005",
  "status": "closed",
  "summary": "Replaced GEPAN in 1988 as a permanent CNES unit that also monitored atmospheric re-entries and orbital debris.",
  "url": "https://cnes.fr/en/projects/geipan"
 },
 {
  "country": "France",
  "name": "GEIPAN (CNES)",
  "type": "agency",
  "start": "2005",
  "end": null,
  "status": "active",
  "summary": "Collects, analyses and archives UAP witness reports and informs the public; CNES says 3.3% of cases remain unidentified after investigation.",
  "url": "https://cnes.fr/en/projects/geipan"
 },
 {
  "country": "France",
  "name": "GEIPAN opens its archives online",
  "type": "release",
  "start": "2007",
  "end": null,
  "status": "active",
  "summary": "After a 2005 audit called for transparency, GEIPAN began publishing its case files and archives on the internet in 2007.",
  "url": "https://geipan.fr/en/node/58791"
 },
 {
  "country": "United Kingdom",
  "name": "Flying Saucer Working Party (Ministry of Defence)",
  "type": "inquiry",
  "start": "1950",
  "end": "1951",
  "status": "closed",
  "summary": "A small Ministry of Defence intelligence study whose 1951 report found nearly all sightings explainable and further investigation unprofitable.",
  "url": "https://media.nationalarchives.gov.uk/index.php/cold-war-ufos"
 },
 {
  "country": "United Kingdom",
  "name": "Ministry of Defence UFO desk",
  "type": "agency",
  "start": "1950",
  "end": "2009-11",
  "status": "closed",
  "summary": "Recorded public UFO reports from the early 1950s until the desk and hotline closed in November 2009, after concluding the reports had no defence value.",
  "url": "https://cdn.nationalarchives.gov.uk/documents/final-tranche-of-UFO-files-released.pdf",
  "dateNote": "TNA dates the start of official reporting to the early 1950s; 1950 is approximate."
 },
 {
  "country": "United Kingdom",
  "name": "Project Condign (Defence Intelligence Staff)",
  "type": "inquiry",
  "start": "1996",
  "end": "2000",
  "status": "closed",
  "summary": "A secret Defence Intelligence study, 'Unidentified Aerial Phenomena in the UK Air Defence Region', that attributed unexplained sightings to natural plasmas; it was released under freedom of information in 2006.",
  "url": "https://phys.org/news/2006-05-mod-reveals-secrets-ufos.amp"
 },
 {
  "country": "United Kingdom",
  "name": "The National Archives UFO files release programme",
  "type": "release",
  "start": "2008",
  "end": "2013-06",
  "status": "closed",
  "summary": "The National Archives published the Ministry of Defence's surviving UFO files in ten tranches, ending in June 2013 with 25 files covering the desk's final two years.",
  "url": "https://cdn.nationalarchives.gov.uk/documents/final-tranche-of-UFO-files-released.pdf"
 },
 {
  "country": "Chile",
  "name": "CEFAA (Comité de Estudios de Fenómenos Aéreos Anómalos, DGAC)",
  "type": "agency",
  "start": "1997-10",
  "end": "2021-10",
  "status": "closed",
  "summary": "Created on 3 October 1997 by Chile's civil aviation directorate to study anomalous aerial phenomena for flight safety; reorganised and renamed in 2021.",
  "url": "https://sefaa.dgac.gob.cl/historia/"
 },
 {
  "country": "Chile",
  "name": "SEFAA (Sección de Estudios de Fenómenos Aéreos Anómalos, DGAC)",
  "type": "agency",
  "start": "2021-10",
  "end": null,
  "status": "active",
  "summary": "CEFAA's successor inside the DGAC, which investigates reports with a scientific method and publishes resolved cases month by month.",
  "url": "https://sefaa.dgac.gob.cl/"
 },
 {
  "country": "Brazil",
  "name": "SIOANI (Sistema de Investigação de Objetos Aéreos Não Identificados)",
  "type": "program",
  "start": "1969",
  "end": null,
  "status": "closed",
  "summary": "A Brazilian Air Force system created in 1969 to investigate UFO reports scientifically, known publicly only after its papers reached the National Archives.",
  "url": "https://www.gov.br/en/government-of-brazil/latest-news/2022/official-ufo-night-in-brazil",
  "dateNote": "End year not stated in the official source (secondary accounts say 1972)."
 },
 {
  "country": "Brazil",
  "name": "Operação Prato (Brazilian Air Force)",
  "type": "inquiry",
  "start": "1977",
  "end": "1978",
  "status": "closed",
  "summary": "An Air Force investigation of lights reported around Colares in Pará; citizens are still seeking its films through Brazil's access-to-information system.",
  "url": "https://www.gov.br/casacivil/pt-br/assuntos/colegiados/comissao-mista-de-reavaliacao-de-informacoes-cmri/decisoes-de-recurso-de-4a-instancia/deliberacoes-anteriores/2012/decisao-0035-60502-000774-2012-53.pdf"
 },
 {
  "country": "Brazil",
  "name": "'Official UFO Night' report (19 May 1986)",
  "type": "release",
  "start": "1986-06",
  "end": "2009-09",
  "status": "closed",
  "summary": "After five fighters were scrambled against 21 radar and visual targets, an Air Force report dated 2 June 1986 said the phenomena seemed intelligent; it was released only on 25 September 2009.",
  "url": "https://www.gov.br/en/government-of-brazil/latest-news/2022/official-ufo-night-in-brazil"
 },
 {
  "country": "Brazil",
  "name": "Portaria 551/GC3 and the National Archives UFO fund",
  "type": "law",
  "start": "2010-08",
  "end": null,
  "status": "active",
  "summary": "A 2010 Air Force ordinance limits the service to receiving and cataloguing UFO reports and sending them yearly to the National Archives, whose UFO fund holds 743 records from 1952 to 2016.",
  "url": "https://www.gov.br/casacivil/pt-br/assuntos/colegiados/comissao-mista-de-reavaliacao-de-informacoes-cmri/decisoes-de-recurso-de-4a-instancia/2025/decisao-298-2025-nup-60141-001724-2024-73.pdf"
 },
 {
  "country": "Peru",
  "name": "OIFAA (Oficina de Investigación de Fenómenos Aéreos Anómalos)",
  "type": "agency",
  "start": "2001-12",
  "end": "2008",
  "status": "closed",
  "summary": "An office created by the Peruvian Air Force at the end of 2001 to investigate anomalous aerial phenomena; it was later closed for about five years for administrative reasons.",
  "url": "https://diariocorreo.pe/peru/anthony-choy-el-abogado-que-no-podia-dejar-45687/",
  "dateNote": "End year approximate: Andina (2013) says the office had been closed for five years."
 },
 {
  "country": "Peru",
  "name": "DIFAA (Departamento de Investigación de Fenómenos Aéreos Anómalos)",
  "type": "agency",
  "start": "2013-10",
  "end": null,
  "status": "unknown",
  "summary": "Relaunched by the Peruvian Air Force in October 2013 to analyse how often and where anomalous aerial phenomena occur and to take public reports with images or testimony.",
  "url": "https://andina.pe/agencia/noticia-fenomenos-aereos-anomalos-peru-podran-reportarse-a-fap-478982.aspx"
 },
 {
  "country": "Argentina",
  "name": "CEFAe (Comisión de Estudio de Fenómenos Aeroespaciales)",
  "type": "agency",
  "start": "2011-05",
  "end": "2019-04",
  "status": "closed",
  "summary": "An Argentine Air Force commission founded on 6 May 2011 to study aerospace phenomena, restructured into the CIAE in 2019.",
  "url": "https://www.lanacion.com.ar/lifestyle/quien-es-y-como-trabaja-el-piloto-militar-que-estudia-los-posibles-avistamientos-en-el-pais-nid30032022/"
 },
 {
  "country": "Argentina",
  "name": "CIAE (Centro de Identificación Aeroespacial)",
  "type": "agency",
  "start": "2019-04",
  "end": null,
  "status": "active",
  "summary": "The Air Force centre created on 4 April 2019 to investigate aerospace events; its 2024 report resolved all 36 qualifying public cases as known causes.",
  "url": "https://argentina.gob.ar/sites/default/files/2018/11/informe-ciae-2024.pdf"
 },
 {
  "country": "Uruguay",
  "name": "CRIDOVNI (Uruguayan Air Force)",
  "type": "agency",
  "start": "1979",
  "end": null,
  "status": "active",
  "summary": "An Air Force commission created in 1979 to receive and investigate UFO reports alongside air traffic control, listed in the Air Force's official structure by decree 49/005.",
  "url": "https://www.montevideo.com.uy/Noticias/Comision-Investigadora-de-Denuncias-de-OVNI-aclara-que-posibles-sucesos-no-son-reales--uc795107"
 },
 {
  "country": "Mexico",
  "name": "Defence ministry release of the Campeche infrared video",
  "type": "release",
  "start": "2004-05",
  "end": "2004-05",
  "status": "closed",
  "summary": "The defence ministry confirmed that Air Force crew filmed 11 unidentified lights over Campeche on 5 March 2004, after the defence secretary gave the video to a journalist.",
  "url": "https://www.cbsnews.com/news/mexican-af-pilots-film-ufos"
 },
 {
  "country": "Mexico",
  "name": "Chamber of Deputies public hearing on anomalous aerial phenomena",
  "type": "hearing",
  "start": "2023-09",
  "end": "2023-09",
  "status": "closed",
  "summary": "The first hearing on the subject in the Mexican Congress, organised by deputy Sergio Gutiérrez Luna, heard pilots, air traffic controllers and foreign guests and saw Jaime Maussan show alleged non-human bodies.",
  "url": "https://comunicacion.diputados.gob.mx/sintesis/LINKSIN/14923_P_MVS_0_CAMARADEDIPUTADOS_LEYESPACIOAEREO_3DIP.pdf"
 },
 {
  "country": "Canada",
  "name": "Project Magnet (Department of Transport)",
  "type": "program",
  "start": "1950",
  "end": "1954",
  "status": "closed",
  "summary": "Radio engineer Wilbert Smith's Transport Canada project tested whether UFOs used magnetic energy and ran an observatory at Shirley's Bay before it was shut down.",
  "url": "https://thecanadianencyclopedia.ca/en/article/ufos-in-canada"
 },
 {
  "country": "Canada",
  "name": "Project Second Storey (Defence Research Board)",
  "type": "inquiry",
  "start": "1952",
  "end": "1954",
  "status": "closed",
  "summary": "An advisory committee chaired by astronomer Peter Millman that standardised a sighting form and concluded UFOs, if real, were not amenable to scientific inquiry.",
  "url": "https://thecanadianencyclopedia.ca/en/article/ufos-in-canada"
 },
 {
  "country": "Canada",
  "name": "Federal UFO records at Library and Archives Canada",
  "type": "release",
  "start": "1947",
  "end": null,
  "status": "active",
  "summary": "Library and Archives Canada holds and has digitised UFO records from National Defence, Transport, the National Research Council and the RCMP, covering about 9,500 sightings.",
  "url": "https://www.canada.ca/en/library-archives/collection/research-help/science-technology/ufos.html",
  "dateNote": "Records span the late 1940s to the 1990s; 1947 is the earliest year LAC cites for accumulated reports."
 },
 {
  "country": "Canada",
  "name": "Sky Canada Project (Office of the Chief Science Advisor)",
  "type": "inquiry",
  "start": "2022",
  "end": "2025-06",
  "status": "closed",
  "summary": "An independent review launched in autumn 2022 of how public UAP reports are handled, published as a preview in January 2025 and a full report in June 2025.",
  "url": "https://ised-isde.canada.ca/site/science/en/node/1257"
 },
 {
  "country": "Japan",
  "name": "Ministry of Defense UFO protocol for the Self-Defense Forces",
  "type": "program",
  "start": "2020-09",
  "end": null,
  "status": "unknown",
  "summary": "Defence Minister Taro Kono ordered the Self-Defense Forces to record, photograph and analyse unidentified aerial objects that could affect Japan's security.",
  "url": "https://japantimes.co.jp/news/2020/09/14/national/japan-defense-ministry-ufo"
 },
 {
  "country": "Japan",
  "name": "Diet members' league for clarifying UAP from a security perspective",
  "type": "inquiry",
  "start": "2024-06",
  "end": null,
  "status": "unknown",
  "summary": "A cross-party group of lawmakers chaired by Yasukazu Hamada that asks the government to create a UAP investigation body and cooperate with the United States.",
  "url": "https://japantimes.co.jp/news/2024/05/28/japan/politics/japan-lawmakers-group-ufos"
 },
 {
  "country": "Spain",
  "name": "Spanish Air Force declassification of UFO files",
  "type": "release",
  "start": "1992-09",
  "end": "1998",
  "status": "closed",
  "summary": "From September 1992 the Air Force declassified its UFO files, depositing 83 files of about 2,000 pages on cases from 1962 to 1995 at the Air Force headquarters library in Madrid.",
  "url": "https://www.escepticos.es/node/2208"
 },
 {
  "country": "Spain",
  "name": "Ministry of Defence online publication of the 'Expedientes OVNI'",
  "type": "release",
  "start": "2016-10",
  "end": null,
  "status": "active",
  "summary": "The Ministry of Defence put 80 declassified files, about 1,900 pages of sighting reports, online in its Biblioteca Virtual de Defensa.",
  "url": "https://theobjective.com/general/2016-10-24/el-ministerio-de-defensa-saca-a-luz-80-expedientes-clasificados-sobre-ovnis-en-espana/"
 },
 {
  "country": "Italy",
  "name": "Italian Air Force UFO reporting (Reparto Generale Sicurezza)",
  "type": "program",
  "start": "1978",
  "end": null,
  "status": "active",
  "summary": "Since a 1978 decision under Prime Minister Giulio Andreotti, the Air Force collects, checks and publishes UFO reports that have no technical or natural explanation.",
  "url": "https://www.aeronautica.difesa.it/en/?p=73883"
 },
 {
  "country": "Denmark",
  "name": "Danish Air Force UFO archive release",
  "type": "release",
  "start": "2009-01",
  "end": "2009-01",
  "status": "closed",
  "summary": "The Air Force released 329 previously classified pages on UFO reports from 1978 to 2002, including more than 200 unsolved cases.",
  "url": "https://www.upi.com/Odd_News/2009/01/30/Denmark-releases-UFO-archives/90411233360944/"
 },
 {
  "country": "Sweden",
  "name": "Defence Staff 'ghost rocket' investigation",
  "type": "inquiry",
  "start": "1946-06",
  "end": "1946-12",
  "status": "closed",
  "summary": "After a 12 June 1946 order, a military committee examined close to 1,000 reports of rocket-like objects, explained many as meteors and never settled the rest; its papers are digitised at the National Archives.",
  "url": "https://riksarkivet.se/resurser/spokraketer"
 },
 {
  "country": "Soviet Union",
  "name": "State research programme on anomalous phenomena ('Setka')",
  "type": "program",
  "start": "1978",
  "end": "1990",
  "status": "closed",
  "summary": "The Academy of Sciences and the Ministry of Defence studied about 3,000 reports over 13 years and explained most as rocket, satellite and balloon effects.",
  "url": "https://www.timeshighereducation.com/node/28966"
 },
 {
  "country": "New Zealand",
  "name": "New Zealand Defence Force UFO files release",
  "type": "release",
  "start": "2010-12",
  "end": "2010-12",
  "status": "closed",
  "summary": "The NZDF placed 15 volumes of redacted UFO correspondence from 1952 to 2009 in public libraries and says it no longer investigates or keeps records of sightings.",
  "url": "https://www.nzdf.mil.nz/assets/Uploads/DocumentLibrary/OIA-2025-5610_Unidentified-objects.pdf"
 },
 {
  "country": "Australia",
  "name": "RAAF ends investigation of unusual aerial sightings",
  "type": "release",
  "start": "1994",
  "end": "1994",
  "status": "closed",
  "summary": "The RAAF stopped investigating UFO reports in 1994 because only about 3% could not be explained and they posed little threat; its records are held by the National Archives of Australia.",
  "url": "https://www.naa.gov.au/blog/flying-saucers-fact-or-fiction"
 },
 {
  "country": "Germany",
  "name": "Federal government answer on unidentified airspace phenomena",
  "type": "release",
  "start": "2026-10",
  "end": "2026-10",
  "status": "closed",
  "summary": "Answering a parliamentary question, the government said it has no findings on UAP, no dedicated reporting channels or definitions and no plans to change its procedures.",
  "url": "https://www.bundestag.de/1229446"
 },
 {
  "country": "Ireland",
  "name": "Defence Forces UFO file release",
  "type": "release",
  "start": "2007-09",
  "end": "2007-09",
  "status": "closed",
  "summary": "The Defence Forces released under freedom of information a UFO dossier covering 1947 to 1984, after which the file was no longer kept.",
  "url": "https://www.irishtimes.com/news/irish-ufos-blast-into-the-light-after-37-years-in-twilight-zone-1.963675"
 },
 {
  "country": "Ireland",
  "name": "Dáil written answer on UAP records",
  "type": "release",
  "start": "2022-06",
  "end": "2022-06",
  "status": "closed",
  "summary": "The Minister for Defence told the Dáil that his department had no contact with other states on UAP and that the Defence Forces held no contemporary UAP records.",
  "url": "https://www.oireachtas.ie/ga/debates/question/2022-06-01/142/"
 },
 {
  "country": "Belgium",
  "name": "Belgian Air Force investigation of the 1989-90 wave",
  "type": "inquiry",
  "start": "1989",
  "end": "1990",
  "status": "closed",
  "summary": "Under operations chief Wilfried De Brouwer the Air Force scrambled two F-16s on 30 March 1990 after radar and police reports, and concluded the evidence did not prove real craft were present.",
  "url": "https://theweek.com/articles/905215/30-years-later-still-dont-know-what-really-happened-during-belgian-ufo-wave"
 },
 {
  "country": "United Nations",
  "name": "General Assembly decisions 32/424 and 33/426 on UFO research",
  "type": "release",
  "start": "1977",
  "end": "1978",
  "status": "closed",
  "summary": "At Grenada's request the General Assembly debated a UN agency for UFO research; Grenada's draft resolutions were not put to a vote, and the Assembly adopted procedural decisions instead.",
  "url": "https://ask.un.org/faq/22686"
 }
];

const year = (d: string | null) => (d ? d.slice(0, 4) : "");
/** "1952–1970", "2022–now", "1966". */
export function span(r: Pick<TrackerRow, "start" | "end" | "status">): string {
  const a = year(r.start), b = year(r.end);
  if (!a) return b;
  if (!b) return r.status === "active" ? `${a}–now` : a;
  return a === b ? a : `${a}–${b}`;
}

export const TYPE_LABEL: Record<TrackerType, string> = { program: "Program", agency: "Agency", inquiry: "Inquiry", hearing: "Hearing", law: "Law", release: "Release" };

/** Countries with how many rows each, most first (the United Nations last). */
export function countries(rows: TrackerRow[] = TRACKER): { name: string; n: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.country, (m.get(r.country) ?? 0) + 1);
  return [...m.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => Number(a.name === "United Nations") - Number(b.name === "United Nations") || b.n - a.n || a.name.localeCompare(b.name));
}
