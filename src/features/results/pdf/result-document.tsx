import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { APP_NAME } from "@/lib/config";
import type { GradeOutcome } from "@/lib/domain/grading";
import { OUTCOME_LABEL, provisionalScoreText, resultOutcome } from "@/lib/results/outcome";
import { pdfSafe, truncate } from "@/lib/results/pdf-text";

/** Everything the result slip shows. Built by the route from an allow-listed view. */
export type ResultSlip = {
  examTitle: string;
  subject: string;
  studentName: string;
  studentEmail: string;
  attemptNo: number;
  startedAt: string;
  submittedAt: string;
  timedOut: boolean;
  score: string;
  maxScore: string;
  percentage: string;
  passMarks: string;
  passed: boolean;
  provisional: boolean;
  counts: { correct: number; incorrect: number; unanswered: number };
  /** null when the exam does not allow reviewing answers. */
  items: Array<{
    number: number;
    stem: string;
    response: string;
    awarded: string | null;
    marks: string;
    outcome: GradeOutcome;
    feedback: string | null;
  }> | null;
  generatedAt: string;
};

const OUTCOME: Record<GradeOutcome, string> = {
  CORRECT: "Correct",
  PARTIAL: "Partly correct",
  INCORRECT: "Incorrect",
  UNANSWERED: "Not answered",
  PENDING: "Awaiting grading",
};

const INK = "#1d1d1f";
const MUTED = "#5f5f66";
const LINE = "#d9d9de";
const ACCENT = "#3b3bb3";

const styles = StyleSheet.create({
  page: { padding: 40, paddingBottom: 56, fontSize: 10, color: INK, fontFamily: "Helvetica" },
  brand: { fontSize: 10, color: ACCENT, fontFamily: "Helvetica-Bold" },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", marginTop: 6 },
  subtitle: { color: MUTED, marginTop: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 16 },
  cell: { width: "50%", marginBottom: 8 },
  label: { color: MUTED, fontSize: 8, textTransform: "uppercase", letterSpacing: 0.5 },
  value: { marginTop: 2 },
  scoreBox: {
    marginTop: 8,
    padding: 14,
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  score: { fontSize: 22, fontFamily: "Helvetica-Bold" },
  outcome: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  note: { color: MUTED, marginTop: 6, fontSize: 9 },
  sectionTitle: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 20, marginBottom: 6 },
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: LINE,
    paddingVertical: 6,
  },
  head: { fontFamily: "Helvetica-Bold", color: MUTED, fontSize: 8 },
  colNo: { width: 24 },
  colQuestion: { flex: 1, paddingRight: 8 },
  colMarks: { width: 64, textAlign: "right" },
  colOutcome: { width: 84, textAlign: "right" },
  small: { color: MUTED, fontSize: 9, marginTop: 2 },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    color: MUTED,
    fontSize: 8,
  },
});

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.cell}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{pdfSafe(value)}</Text>
    </View>
  );
}

function ResultDocument({ slip }: { slip: ResultSlip }) {
  const outcome =
    OUTCOME_LABEL[
      resultOutcome({ passed: slip.passed, status: slip.provisional ? "PROVISIONAL" : "FINAL" })
    ];
  return (
    <Document title={pdfSafe(`${slip.examTitle} — ${slip.studentName}`)} author={APP_NAME}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>{pdfSafe(APP_NAME)} · Result slip</Text>
        <Text style={styles.title}>{pdfSafe(slip.examTitle)}</Text>
        <Text style={styles.subtitle}>{pdfSafe(slip.subject)}</Text>

        <View style={styles.grid}>
          <Field label="Student" value={`${slip.studentName} (${slip.studentEmail})`} />
          <Field label="Attempt" value={`#${slip.attemptNo}`} />
          <Field label="Started" value={slip.startedAt} />
          <Field
            label="Finished"
            value={`${slip.submittedAt}${slip.timedOut ? " (time ran out)" : ""}`}
          />
        </View>

        <View style={styles.scoreBox}>
          <View>
            <Text style={styles.label}>{slip.provisional ? "Score so far" : "Score"}</Text>
            <Text style={styles.score}>
              {slip.provisional
                ? provisionalScoreText(slip.score, slip.maxScore)
                : `${slip.score} / ${slip.maxScore} (${slip.percentage}%)`}
            </Text>
          </View>
          <View>
            <Text style={[styles.label, { textAlign: "right" }]}>Outcome</Text>
            <Text style={[styles.outcome, { textAlign: "right" }]}>{outcome}</Text>
            <Text style={[styles.small, { textAlign: "right" }]}>Pass mark {slip.passMarks}</Text>
          </View>
        </View>
        <Text style={styles.note}>
          {slip.counts.correct} correct · {slip.counts.incorrect} incorrect ·{" "}
          {slip.counts.unanswered} not answered
          {slip.provisional
            ? " · Some answers are still waiting for a teacher, so the score may change."
            : ""}
        </Text>

        {slip.items ? (
          <View>
            <Text style={styles.sectionTitle}>Questions</Text>
            <View style={[styles.row, { paddingVertical: 4 }]} fixed>
              <Text style={[styles.head, styles.colNo]}>#</Text>
              <Text style={[styles.head, styles.colQuestion]}>QUESTION AND ANSWER</Text>
              <Text style={[styles.head, styles.colMarks]}>MARKS</Text>
              <Text style={[styles.head, styles.colOutcome]}>RESULT</Text>
            </View>
            {slip.items.map((item) => (
              <View key={item.number} style={styles.row} wrap={false}>
                <Text style={styles.colNo}>{item.number}</Text>
                <View style={styles.colQuestion}>
                  <Text>{pdfSafe(truncate(item.stem, 400))}</Text>
                  <Text style={styles.small}>
                    Answer: {item.response ? pdfSafe(truncate(item.response, 600)) : "(blank)"}
                  </Text>
                  {item.feedback ? (
                    <Text style={styles.small}>
                      Feedback: {pdfSafe(truncate(item.feedback, 600))}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.colMarks}>
                  {item.awarded === null ? "-" : item.awarded} / {item.marks}
                </Text>
                <Text style={styles.colOutcome}>{OUTCOME[item.outcome]}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.footer} fixed>
          <Text>{pdfSafe(`Generated ${slip.generatedAt}`)}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderResultPdf(slip: ResultSlip): Promise<Uint8Array<ArrayBuffer>> {
  const buffer = await renderToBuffer(<ResultDocument slip={slip} />);
  return new Uint8Array(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer,
  );
}
