/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { candlesDocument, candlesText, CANDLE_TIMEFRAMES, periodShift, periodStart, priceCandles, type CandleTimeframe, type PriceCandles } from './candles';

// The shared test vector of the workspace pattern candles-feed (agentic .claude/docs/patterns/candles-feed/vector.json),
// copied inline (periodStart, previousStart and the five cases): the ETF brand block and the accounts app check the same
// series and the same expected entries
const VECTOR: {
  periodStart: Array<{ timeframe: CandleTimeframe; date: string; start: string }>;
  previousStart: Array<{ timeframe: Exclude<CandleTimeframe, 'D'>; start: string; previous: string }>;
  cases: Array<{ name: string; symbol: string; bars: Array<{ date: string; close: number }>; expected: PriceCandles | null }>;
} =
{
 "periodStart": [
  {
   "timeframe": "W",
   "date": "2026-03-01",
   "start": "2026-02-23"
  },
  {
   "timeframe": "W",
   "date": "2026-03-02",
   "start": "2026-03-02"
  },
  {
   "timeframe": "W",
   "date": "2027-01-01",
   "start": "2026-12-28"
  },
  {
   "timeframe": "M",
   "date": "2028-02-29",
   "start": "2028-02-01"
  },
  {
   "timeframe": "Q",
   "date": "2026-05-31",
   "start": "2026-04-01"
  },
  {
   "timeframe": "Q",
   "date": "2026-12-31",
   "start": "2026-10-01"
  },
  {
   "timeframe": "Y",
   "date": "2026-12-31",
   "start": "2026-01-01"
  },
  {
   "timeframe": "D",
   "date": "2026-12-04",
   "start": "2026-12-04"
  }
 ],
 "previousStart": [
  {
   "timeframe": "W",
   "start": "2026-01-05",
   "previous": "2025-12-29"
  },
  {
   "timeframe": "M",
   "start": "2026-01-01",
   "previous": "2025-12-01"
  },
  {
   "timeframe": "M",
   "start": "2026-03-01",
   "previous": "2026-02-01"
  },
  {
   "timeframe": "Q",
   "start": "2026-01-01",
   "previous": "2025-10-01"
  },
  {
   "timeframe": "Y",
   "start": "2026-01-01",
   "previous": "2025-01-01"
  }
 ],
 "cases": [
  {
   "name": "borders: the month, the quarter and the year start on one date (2026-01-01), the last two weeks each lose a day to a holiday (2025-12-25, 2026-01-01), closes rounded to 4 decimals, ATH before each of the two months",
   "symbol": "AAAA",
   "bars": [
    {
     "date": "2023-06-15",
     "close": 50
    },
    {
     "date": "2024-03-11",
     "close": 80.12344
    },
    {
     "date": "2024-11-20",
     "close": 60
    },
    {
     "date": "2025-02-03",
     "close": 70
    },
    {
     "date": "2025-05-19",
     "close": 95
    },
    {
     "date": "2025-07-10",
     "close": 90
    },
    {
     "date": "2025-09-30",
     "close": 88
    },
    {
     "date": "2025-10-01",
     "close": 85
    },
    {
     "date": "2025-11-03",
     "close": 99.99996
    },
    {
     "date": "2025-11-28",
     "close": 97
    },
    {
     "date": "2025-12-01",
     "close": 96
    },
    {
     "date": "2025-12-12",
     "close": 101
    },
    {
     "date": "2025-12-15",
     "close": 91
    },
    {
     "date": "2025-12-22",
     "close": 93
    },
    {
     "date": "2025-12-23",
     "close": 94
    },
    {
     "date": "2025-12-24",
     "close": 92
    },
    {
     "date": "2025-12-26",
     "close": 95
    },
    {
     "date": "2025-12-29",
     "close": 96.5
    },
    {
     "date": "2025-12-30",
     "close": 98
    },
    {
     "date": "2025-12-31",
     "close": 97.25
    },
    {
     "date": "2026-01-02",
     "close": 99
    }
   ],
   "expected": {
    "asOf": "2026-01-02",
    "close": 99,
    "since": "2023-06-15",
    "D": [
     [
      "2025-12-30",
      98,
      98,
      98
     ],
     [
      "2025-12-31",
      97.25,
      97.25,
      97.25
     ],
     [
      "2026-01-02",
      99,
      99,
      99
     ]
    ],
    "W": [
     [
      "2025-12-15",
      91,
      91,
      91
     ],
     [
      "2025-12-22",
      92,
      95,
      95
     ],
     [
      "2025-12-29",
      96.5,
      99,
      99
     ]
    ],
    "M": [
     [
      "2025-11-01",
      97,
      100,
      97
     ],
     [
      "2025-12-01",
      91,
      101,
      97.25
     ],
     [
      "2026-01-01",
      99,
      99,
      99
     ]
    ],
    "Q": [
     [
      "2025-07-01",
      88,
      90,
      88
     ],
     [
      "2025-10-01",
      85,
      101,
      97.25
     ],
     [
      "2026-01-01",
      99,
      99,
      99
     ]
    ],
    "Y": [
     [
      "2024-01-01",
      60,
      80.1234,
      60
     ],
     [
      "2025-01-01",
      70,
      101,
      97.25
     ],
     [
      "2026-01-01",
      99,
      99,
      99
     ]
    ],
    "ath": [
     [
      100,
      "2025-11-03"
     ],
     [
      101,
      "2025-12-12"
     ]
    ]
   }
  },
  {
   "name": "young and thin: listed inside the previous month (a partial candle, kept), a week without bars (null), no bars before the listing (null), no ATH before the previous month (null)",
   "symbol": "BBBB",
   "bars": [
    {
     "date": "2026-02-17",
     "close": 10
    },
    {
     "date": "2026-02-18",
     "close": 10.5
    },
    {
     "date": "2026-02-27",
     "close": 9.8
    },
    {
     "date": "2026-03-02",
     "close": 10.2
    },
    {
     "date": "2026-03-03",
     "close": 10.4
    },
    {
     "date": "2026-03-16",
     "close": 10.1
    },
    {
     "date": "2026-03-18",
     "close": 10.3
    }
   ],
   "expected": {
    "asOf": "2026-03-18",
    "close": 10.3,
    "since": "2026-02-17",
    "D": [
     [
      "2026-03-03",
      10.4,
      10.4,
      10.4
     ],
     [
      "2026-03-16",
      10.1,
      10.1,
      10.1
     ],
     [
      "2026-03-18",
      10.3,
      10.3,
      10.3
     ]
    ],
    "W": [
     [
      "2026-03-02",
      10.2,
      10.4,
      10.4
     ],
     null,
     [
      "2026-03-16",
      10.1,
      10.3,
      10.3
     ]
    ],
    "M": [
     null,
     [
      "2026-02-01",
      9.8,
      10.5,
      9.8
     ],
     [
      "2026-03-01",
      10.1,
      10.4,
      10.3
     ]
    ],
    "Q": [
     null,
     null,
     [
      "2026-01-01",
      9.8,
      10.5,
      10.3
     ]
    ],
    "Y": [
     null,
     null,
     [
      "2026-01-01",
      9.8,
      10.5,
      10.3
     ]
    ],
    "ath": [
     null,
     [
      10.5,
      "2026-02-18"
     ]
    ]
   }
  },
  {
   "name": "outside candle and ATH inside the current month: the previous week closes went under the low and over the high of the week before, the highest close of all is in the current month so both ATH values stay the older tie (the earliest date of two equal closes); input out of order, a repeated date (the last one read wins), a zero close and a bad date dropped",
   "symbol": "CCCC",
   "bars": [
    {
     "date": "2026-06-30",
     "close": 38
    },
    {
     "date": "2026-06-29",
     "close": 42.5
    },
    {
     "date": "2025-01-06",
     "close": 20
    },
    {
     "date": "2025-08-14",
     "close": 40
    },
    {
     "date": "2026-02-10",
     "close": 40
    },
    {
     "date": "2026-04-30",
     "close": 30
    },
    {
     "date": "2026-05-04",
     "close": 31
    },
    {
     "date": "2026-05-20",
     "close": 35
    },
    {
     "date": "2026-05-29",
     "close": 33
    },
    {
     "date": "2026-06-03",
     "close": 35.5
    },
    {
     "date": "2026-06-16",
     "close": 34
    },
    {
     "date": "2026-06-19",
     "close": 33
    },
    {
     "date": "2026-06-22",
     "close": 32
    },
    {
     "date": "2026-06-24",
     "close": 36
    },
    {
     "date": "2026-06-26",
     "close": 33.5
    },
    {
     "date": "2026-06-17",
     "close": 0
    },
    {
     "date": "06/18/2026",
     "close": 50
    },
    {
     "date": "2026-06-30",
     "close": 39
    }
   ],
   "expected": {
    "asOf": "2026-06-30",
    "close": 39,
    "since": "2025-01-06",
    "D": [
     [
      "2026-06-26",
      33.5,
      33.5,
      33.5
     ],
     [
      "2026-06-29",
      42.5,
      42.5,
      42.5
     ],
     [
      "2026-06-30",
      39,
      39,
      39
     ]
    ],
    "W": [
     [
      "2026-06-15",
      33,
      34,
      33
     ],
     [
      "2026-06-22",
      32,
      36,
      33.5
     ],
     [
      "2026-06-29",
      39,
      42.5,
      39
     ]
    ],
    "M": [
     [
      "2026-04-01",
      30,
      30,
      30
     ],
     [
      "2026-05-01",
      31,
      35,
      33
     ],
     [
      "2026-06-01",
      32,
      42.5,
      39
     ]
    ],
    "Q": [
     null,
     [
      "2026-01-01",
      40,
      40,
      40
     ],
     [
      "2026-04-01",
      30,
      42.5,
      39
     ]
    ],
    "Y": [
     null,
     [
      "2025-01-01",
      20,
      40,
      40
     ],
     [
      "2026-01-01",
      30,
      42.5,
      39
     ]
    ],
    "ath": [
     [
      40,
      "2025-08-14"
     ],
     [
      40,
      "2025-08-14"
     ]
    ]
   }
  },
  {
   "name": "two bars: an entry, the day before the previous one is null",
   "symbol": "EEEE",
   "bars": [
    {
     "date": "2026-12-03",
     "close": 5
    },
    {
     "date": "2026-12-04",
     "close": 5.5
    }
   ],
   "expected": {
    "asOf": "2026-12-04",
    "close": 5.5,
    "since": "2026-12-03",
    "D": [
     null,
     [
      "2026-12-03",
      5,
      5,
      5
     ],
     [
      "2026-12-04",
      5.5,
      5.5,
      5.5
     ]
    ],
    "W": [
     null,
     null,
     [
      "2026-11-30",
      5,
      5.5,
      5.5
     ]
    ],
    "M": [
     null,
     null,
     [
      "2026-12-01",
      5,
      5.5,
      5.5
     ]
    ],
    "Q": [
     null,
     null,
     [
      "2026-10-01",
      5,
      5.5,
      5.5
     ]
    ],
    "Y": [
     null,
     null,
     [
      "2026-01-01",
      5,
      5.5,
      5.5
     ]
    ],
    "ath": [
     null,
     null
    ]
   }
  },
  {
   "name": "one bar: no entry",
   "symbol": "DDDD",
   "bars": [
    {
     "date": "2026-12-04",
     "close": 5
    }
   ],
   "expected": null
  }
 ]
};

describe('candles', () => {
  test('periodStart: the day, the Monday, the first of the month, quarter and year', () => {
    for (const c of VECTOR.periodStart) expect([c.timeframe, c.date, periodStart(c.timeframe, c.date)]).toEqual([c.timeframe, c.date, c.start]);
  });

  test('periodShift one period back (previousStart), forward again and two back', () => {
    for (const c of VECTOR.previousStart) {
      expect([c.timeframe, c.start, periodShift(c.timeframe, c.start, -1)]).toEqual([c.timeframe, c.start, c.previous]);
      expect(periodShift(c.timeframe, c.previous, 1)).toBe(c.start);
    }
    expect(periodShift('M', '2026-01-01', -2)).toBe('2025-11-01');
    expect(periodShift('W', '2026-01-05', -2)).toBe('2025-12-22');
  });

  test('priceCandles gives exactly the expected entry of every case of the vector, key order included', () => {
    for (const c of VECTOR.cases) {
      const entry = priceCandles(c.bars);
      expect(entry).toEqual(c.expected);
      expect(JSON.stringify(entry)).toBe(JSON.stringify(c.expected));
    }
  });

  const entry = (close: number): PriceCandles => ({
    asOf: '2026-12-04', close, since: '2026-12-03', D: [null, ['2026-12-03', 5, 5, 5], ['2026-12-04', close, close, close]],
    W: [null, null, ['2026-11-30', 5, close, close]], M: [null, null, ['2026-12-01', 5, close, close]],
    Q: [null, null, ['2026-10-01', 5, close, close]], Y: [null, null, ['2026-01-01', 5, close, close]], ath: [null, null],
  });
  const stamp1 = '2026-12-05T01:00:00Z';
  const stamp2 = '2026-12-06T01:00:00Z';

  test('candlesDocument: fresh over published, a ticker without a fresh entry keeps the published one, a ticker out of the index is dropped', () => {
    const published = candlesDocument(null, new Map([['AAA', entry(5.5)], ['BBB', entry(6)], ['OLD', entry(7)]]), ['AAA', 'BBB', 'OLD'], stamp1);
    expect([published.schemaVersion, published.basis, published.timeframes, published.counts, Object.keys(published)]).toEqual([
      1, 'Close', Array.from(CANDLE_TIMEFRAMES), { symbols: 3 }, ['schemaVersion', 'generatedAt', 'basis', 'source', 'timeframes', 'counts', 'candles'],
    ]);
    const next = candlesDocument(published, new Map([['AAA', entry(9)]]), ['BBB', 'AAA'], stamp2);
    expect(Object.keys(next.candles)).toEqual(['AAA', 'BBB']);
    expect(next.candles.AAA).toEqual(entry(9));
    expect(next.candles.BBB).toEqual(entry(6));
    expect(next.counts).toEqual({ symbols: 2 });
  });

  test('candlesDocument: generatedAt stays when nothing else moved and moves when an entry moved', () => {
    const first = candlesDocument(null, new Map([['AAA', entry(5.5)]]), ['AAA'], stamp1);
    expect(candlesDocument(first, new Map([['AAA', entry(5.5)]]), ['AAA'], stamp2).generatedAt).toBe(stamp1);
    expect(candlesDocument(first, new Map(), ['AAA'], stamp2).generatedAt).toBe(stamp1);
    expect(candlesDocument(first, new Map([['AAA', entry(5.6)]]), ['AAA'], stamp2).generatedAt).toBe(stamp2);
  });

  test('candlesText: the exact text of a two-symbol document and of an empty one', () => {
    const doc = candlesDocument(null, new Map([['BBB', entry(6)], ['AAA', entry(5.5)]]), ['AAA', 'BBB'], stamp1);
    const line = (close: number) => `{"asOf":"2026-12-04","close":${close},"since":"2026-12-03","D":[null,["2026-12-03",5,5,5],["2026-12-04",${close},${close},${close}]],"W":[null,null,["2026-11-30",5,${close},${close}]],"M":[null,null,["2026-12-01",5,${close},${close}]],"Q":[null,null,["2026-10-01",5,${close},${close}]],"Y":[null,null,["2026-01-01",5,${close},${close}]],"ath":[null,null]}`;
    expect(candlesText(doc)).toBe([
      '{',
      '"schemaVersion": 1,',
      `"generatedAt": "${stamp1}",`,
      '"basis": "Close",',
      '"source": "Yahoo Finance public chart API (split-adjusted daily close)",',
      '"timeframes": ["D","W","M","Q","Y"],',
      '"counts": {"symbols":2},',
      '"candles": {',
      `"AAA": ${line(5.5)},`,
      `"BBB": ${line(6)}`,
      '}',
      '}',
      '',
    ].join('\n'));
    const empty = candlesDocument(null, new Map(), [], stamp1);
    expect(candlesText(empty)).toBe(`{\n"schemaVersion": 1,\n"generatedAt": "${stamp1}",\n"basis": "Close",\n"source": "Yahoo Finance public chart API (split-adjusted daily close)",\n"timeframes": ["D","W","M","Q","Y"],\n"counts": {"symbols":0},\n"candles": {}\n}\n`);
  });
});
