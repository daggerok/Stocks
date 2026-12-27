/// <reference lib="esnext" />
/**
 * The stock list holds ordinary shares only (owner 2026-12-26). The SEC table names tickers, not what they are, and Yahoo calls
 * closed-end funds, units and warrants EQUITY like any stock, so this module tells them apart. Pure functions, no IO.
 *
 * - closed-end fund: the list below, what TradingView types `fund, closedend` among the published stocks on 2026-12-27. Two of its
 *   356 are not here: EQS files a 10-K as a business development company, and DXR (Daxor) makes medical instruments
 * - unit, warrant or right of Nasdaq: five letters, the last one U, W or R, next to a shorter ticker of the same company that it
 *   starts with (KFIIU and KFII, DJTWW and DJT); the NYSE writes them ABC-UN, ABC-WT, which isOperatingTicker leaves out
 * - ordinary: every other ticker of the company starts with this one (VII, VII-UN, VII-WT). Only this proves that a security without a
 *   market cap at Yahoo is a stock: a note or a preferred share (CCZ of CMCSA, ACGLN of ACGL) never is that ticker. The only ticker of
 *   a company proves nothing (ELC is a bond, DPU a stock): such a stock is in ORDINARY_SHARES
 * REITs, partnerships, business development companies, ADRs and share classes are ordinary shares here
 */

export type ShareKind = 'ordinary' | 'closed-end fund' | 'unit, warrant or right' | null;
type Listed = { ticker: string; cik: number };

/** Stocks the rules cannot prove (TradingView: common stock or DR, 2026-12-27); name: Yahoo has the name of another security */
export const ORDINARY_SHARES: Record<string, { cik: number; name?: string }> = {
  ADBT: { cik: 2084227 }, // Advasa Holdings
  DPU: { cik: 1938865, name: 'Nexpu Ltd.' }, // Yahoo: "DB Commodity Long ETN"
  OAKH: { cik: 2118032 }, // Oak Hill Bio, RACC before
  PSNYW: { cik: 1884082 }, // Polestar class C-1 ADS, not a warrant
};

/** Closed-end funds as `TICKER CIK`; an entry holds for its company only, a later company with the ticker is read as any other */
export const CLOSED_END_FUNDS: Record<string, number> = Object.fromEntries(`
  ACP 1503290, ACV 1636289, ADX 2230, AEF 846676, AFB 1162027, AGD 1362481, AIO 1778114, AOD 1379400, ARDC 1515324, ASA 1230869, ASG 786035
  ASGI 1793855, AVK 1219120, AWF 906013, AWP 1390195, BANX 1578987, BBN 1493683, BCAT 1809541, BCV 9521, BCX 1506289, BDJ 1332283, BGB 1546429
  BGH 1521404, BGR 1306550, BGT 1287480, BGX 1504234, BGY 1393299, BHK 1160864, BHV 1169034, BIT 1562818, BKT 832327, BLW 1233681, BME 1314966
  BMEZ 1785971, BMN 1832871, BOE 1320375, BOT 2081119, BPRE 1551047, BRW 826020, BSL 1486298, BST 1616678, BSTZ 1768666, BTO 925683, BTT 1528437
  BTX 1836057, BTZ 1379384, BUI 1528988, BWG 1504545, CAF 1368493, CCD 1602584, CCIF 1517767, CEE 860489, CEF 1726122, CET 18748, CEV 1074692
  CGO 1285650, CHI 1171471, CHW 1396277, CHY 1222719, CII 1278895, CIK 810766, CLM 814083, CPZ 1717457, CRF 33934, CSQ 1275214, DBL 1525201, DFP 1559991
  DHF 1057861, DHY 1061353, DLY 1788399, DMA 1523289, DMB 1565381, DMO 1478102, DNP 806628, DPG 1515671, DSL 1566388, DSM 855887, DSU 1051003
  DTF 879535, DXYZ 1843974, EAD 1210123, EARN 1560672, ECAT 1864843, ECC 1604174, ECF 793040, EDD 1388141, EDF 1501103, EEA 791718, EFR 1258623
  EFT 1288992, EHI 1228509, EIC 1754836, EIM 1176984, EMD 1227862, EMF 809708, EMO 1517518, EOD 1386067, EOI 1300391, EOS 1308335, EOT 1454741
  ERC 1227073, ERH 1279014, ETB 1308927, ETG 1270523, ETJ 1395325, ETO 1281926, ETV 1322436, ETW 1322435, ETX 1563696, ETY 1340736, EVF 1070732
  EVG 1287498, EVN 1074540, EVT 1253327, EVV 1222922, EXG 1379438, FAX 790500, FFA 1291334, FFC 1174164, FINS 1745059, FLC 1245648, FMN 1199004
  FMY 1319183, FOF 1375340, FPF 1567569, FRA 1259708, FSCO 1568194, FSSL 2065812, FT 833040, FTF 1233087, FTHY 1810523, FUND 825202, GAB 794685
  GAM 40417, GBAB 1495825, GCV 845611, GDL 1378701, GDO 1472341, GDV 1260729, GF 858706, GGN 1313510, GGT 921671, GGZ 1585855, GHY 1554697, GLO 1350869
  GLQ 1316463, GLU 1282957, GLV 1288795, GNT 1438893, GOF 1380936, GRF 850027, GRX 1391437, GUG 1864208, GUT 1080720, HEQ 1496749, HERZ 880406
  HFRO 1710680, HGLB 1622148, HIO 910068, HIX 1058239, HPF 1189740, HPI 1176199, HPS 1215913, HQH 805267, HQL 884121, HTD 1260041, HYI 1497186
  HYT 1222401, IAF 779336, IDE 1417802, IFN 917100, IGA 1332943, IGD 1285890, IGI 1462586, IGR 1268884, IIF 916618, IIM 885601, IQI 885125, ISD 1534880
  JCE 1385763, JFR 1276533, JGH 1615905, JHI 759828, JHS 759866, JLS 1472215, JMM 838131, JOF 859796, JPC 1216583, JQC 1227476, JRI 1539337, JRS 1158289
  KF 748691, KIO 1515940, KYN 1293613, LDP 1548717, LEO 818972, LGI 1278211, MCI 275694, MCN 1289868, MEGI 1855066, MFM 801961, MGF 811922, MHD 1034665
  MHF 830487, MIN 826735, MIY 890393, MMD 1518557, MMT 809173, MMU 886043, MPA 891038, MPV 831655, MQY 890196, MSD 904112, MUA 901243, MUC 1051004
  MUJ 1053988, MXE 863900, MXF 65433, MYI 883412, MYN 882150, NAC 1074952, NAD 1083839, NAN 1074769, NAZ 892992, NBB 1478888, NBH 1178839, NBXG 1843181
  NCA 818851, NCV 1214935, NCZ 1227857, NDMO 1793129, NEA 1195737, NFJ 1260563, NHS 1487610, NIE 1383441, NIM 890119, NKX 1195738, NMAI 1861115
  NMCO 1774342, NMI 830271, NML 1562051, NMS 1607997, NMT 897419, NMZ 1266585, NNY 818850, NPCT 1835068, NPFD 1865389, NPV 897421, NRK 1195739
  NRO 1261166, NUV 812801, NUW 1450445, NVG 1090116, NXG 1506488, NXP 883618, NZF 1137887, OCCI 1716951, OIA 835333, OPP 1678130, OXLC 1495222
  PAI 75398, PAXS 1886878, PCF 810943, PCM 908187, PCN 1160990, PCQ 1140411, PDCC 1998043, PDI 1510599, PDO 1798618, PDT 855886, PDX 1756908, PEO 216851
  PFD 868578, PFL 1244183, PFN 1296250, PFO 882071, PGP 1318025, PGZ 1557523, PHK 1219360, PHYS 1477049, PIM 830622, PML 1170299, PMM 844790, PMO 900422
  PNI 1170311, PPT 827773, PSF 1498612, PSLV 1494728, PTA 1793882, PTY 1190935, PWRL 2052053, QQQX 1608741, RA 1655099, RCG 919567, RCS 916183
  RFI 891290, RFM 1790177, RFMZ 1817159, RGT 1514490, RIV 1501072, RLTY 1866874, RMI 1746967, RMM 1771226, RMMZ 1870833, RMT 912147, RNP 1224450
  RQI 1157842, RSF 1644771, RVI 2085091, RVII 2131040, RVT 804116, SABA 828803, SBI 882300, SCD 1270131, SDHY 1812923, SOR 91847, SPE 897802
  SPMC 1930147, SPPP 1539190, SPXX 1338561, SRV 1400897, STEW 102426, STK 1471420, SWZ 813623, TBLD 1820378, TDF 919893, TEI 909112, THQ 1604522
  THW 1635977, TSI 809559, TWN 804123, TY 99614, TYG 1268533, USA 799195, UTF 1275617, UTG 1263994, VBF 5094, VCV 895531, VCX 1867090, VGI 1528811
  VGM 880892, VKI 908993, VKQ 877463, VLT 846671, VMO 884152, VPV 895528, VTN 883265, VVR 1059386, WDI 1819559, WEA 1163792, WIA 1254370, WIW 1267902
  XFLT 1703079, ZTR 836412
`.trim().split(/,\s*|\n\s*/).map((entry) => entry.trim().split(' ')).map(([ticker, cik]) => [ticker, Number(cik)]));

const own = <T>(list: Record<string, T>, key: string): T | undefined => (Object.prototype.hasOwnProperty.call(list, key) ? list[key] : undefined);

/** The tickers of every company (CIK) of the SEC table */
export function tickersByCompany(table: Iterable<Listed>): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const { ticker, cik } of Array.from(table)) out.set(cik, (out.get(cik) ?? []).concat(ticker));
  return out;
}

/** What a ticker is, null when nothing proves it; `tickers`: every ticker of its company */
export function shareKind({ ticker, cik }: Listed, tickers: readonly string[]): ShareKind {
  if (own(ORDINARY_SHARES, ticker)?.cik === cik) return 'ordinary';
  if (own(CLOSED_END_FUNDS, ticker) === cik) return 'closed-end fund';
  const others = tickers.filter((t) => t !== ticker);
  if (/^[A-Z]{4}[UWR]$/.test(ticker) && others.some((t) => t.length > 1 && ticker.startsWith(t))) return 'unit, warrant or right';
  return others.length > 0 && others.every((t) => t.startsWith(ticker)) ? 'ordinary' : null;
}
