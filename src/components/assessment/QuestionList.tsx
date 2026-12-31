/** Các câu của clinicalQuestions.ts dưới dạng thẻ, dùng ở màn câu hỏi riêng và bước Trước khi kê của phác đồ. */
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { ChoiceGrid, HeaderChoice, QuestionCard, ScaleGrid, UNSURE_SHORT } from '@/components/assessment/QuestionCard';
import { Text } from '@/components/base/Text';
import { TextLink } from '@/components/base/ui';
import { useStore } from '@/lib/store';
import {
  addOther,
  answerText,
  isOther,
  OTHER_MAX,
  otherSuggestions,
  otherText,
  toggleAnswer,
  UNABLE,
  visibleQuestions,
  type Answer,
  type Answers,
  type Question,
} from '@/lib/assessment/clinicalQuestions';
import { maskDateInput } from '@/lib/format';
import { C, numeric, radius, space, T } from '@/theme';

/** Ngày gõ dd/mm/yyyy, số có dấu phẩy. Gõ dở vẫn đưa ra ngoài để bước lưu báo lỗi, không tự bỏ. */
function TypedAnswer({
  q,
  value,
  onChange,
  error,
}: {
  q: Question;
  value: Answer | undefined;
  onChange: (v: Answer | undefined) => void;
  error: boolean;
}) {
  const date = q.kind === 'date';
  const shown =
    value === undefined || value === UNABLE ? '' : date ? answerText(q, value) : String(value).replace('.', ',');
  const [text, setText] = useState(shown);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(shown);
  }
  const put = (v: Answer | undefined) => {
    setLast(v);
    onChange(v);
  };
  const type = (t: string) => {
    if (date) {
      const s = maskDateInput(t);
      const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      setText(s);
      put(s === '' ? undefined : m ? `${m[3]}-${m[2]}-${m[1]}` : s);
    } else {
      const s = t.replace(/[^0-9.,]/g, '');
      setText(s);
      put(s === '' ? undefined : Number(s.replace(',', '.')));
    }
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingBottom: space.xs }}>
      <TextInput
        testID={`ch-${q.id}-o`}
        accessibilityLabel={`${q.label}${q.unit ? `, ${q.unit}` : ''}`}
        value={text}
        onChangeText={type}
        keyboardType={date ? 'number-pad' : 'decimal-pad'}
        maxLength={date ? 10 : 6}
        placeholder={date ? 'dd/mm/yyyy' : 'Nhập số'}
        placeholderTextColor={C.textFaint}
        style={[
          {
            width: 150,
            minHeight: 48,
            borderWidth: error ? 2 : 1,
            borderColor: error ? C.red : C.cardBorder,
            borderRadius: radius.m,
            paddingHorizontal: space.m,
            fontSize: T.body,
            color: C.text,
          },
          numeric,
        ]}
      />
      {q.unit ? <Text style={{ color: C.textBody, fontWeight: '600' }}>{q.unit}</Text> : null}
    </View>
  );
}

/** Ô nhập mục ngoài danh sách. Mục đã nhập hiện thành ô chọn trong lưới. */
function OtherInput({ q, onAdd }: { q: Question; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    onAdd(text);
    setText('');
  };
  return (
    <View style={{ gap: space.xs, paddingBottom: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <TextInput
          testID={`ch-${q.id}-khac`}
          accessibilityLabel={`${q.label}, mục khác`}
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          onBlur={() => text.trim() && add()}
          returnKeyType="done"
          maxLength={OTHER_MAX}
          placeholder="Khác (tự nhập)"
          placeholderTextColor={C.textFaint}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 48,
            borderWidth: 1,
            borderColor: C.cardBorder,
            borderRadius: radius.m,
            paddingHorizontal: space.m,
            fontSize: T.body,
            color: C.text,
          }}
        />
        <TextLink label="Thêm" onPress={add} />
      </View>
      {text ? (
        <Text style={{ color: C.textSoft, fontSize: T.small }}>Không ghi tên người hoặc số điện thoại.</Text>
      ) : null}
    </View>
  );
}

export function QuestionList({
  questions,
  answers,
  onChange,
  problems = {},
  previous,
}: {
  questions: readonly Question[];
  answers: Answers;
  onChange: (a: Answers) => void;
  problems?: Record<string, string>;
  /** Câu trả lời của lần kê trước, chỉ để xem. */
  previous?: Answers;
}) {
  const { data, me } = useStore();
  return (
    <View style={{ gap: space.m }}>
      {visibleQuestions(questions, answers).map((q) => {
        const v = answers[q.id];
        const set = (next: Answer | undefined) => {
          const rest = { ...answers };
          delete rest[q.id];
          onChange(next === undefined ? rest : { ...rest, [q.id]: next });
        };
        // Mục tự nhập đang chọn, rồi mục bác sĩ này từng nhập để chọn lại.
        const typed = q.other ? (Array.isArray(v) ? v.filter(isOther) : []) : [];
        const earlier = q.other ? otherSuggestions(data, q.id, me?.id) : [];
        const extra = [...new Set([...typed, ...earlier])].filter(
          (c) => typed.includes(c) || !typed.some((t) => otherText(t).toLowerCase() === otherText(c).toLowerCase()),
        );
        const options = [...(q.options ?? []), ...extra.map((c) => ({ code: c, label: otherText(c) }))];
        return (
          <QuestionCard
            key={q.id}
            testID={`cau-hoi-${q.id}`}
            title={q.label}
            optional={q.optional}
            answered={v !== undefined && !problems[q.id]}
            error={problems[q.id]}
            previous={previous?.[q.id] !== undefined ? `Lần trước: ${answerText(q, previous[q.id])}` : null}
            action={
              q.unsure ? (
                <HeaderChoice
                  testID={`ch-${q.id}-${UNABLE}`}
                  name={q.label}
                  label={UNSURE_SHORT}
                  on={v === UNABLE}
                  onPress={() => set(v === UNABLE ? undefined : UNABLE)}
                />
              ) : null
            }
          >
            {q.kind === 'scale' ? (
              <ScaleGrid
                label={q.label}
                testID={`ch-${q.id}`}
                min={q.min}
                max={q.max}
                value={typeof v === 'number' ? v : null}
                onPick={(n) => set(v === n ? undefined : n)}
              />
            ) : q.kind === 'number' || q.kind === 'date' ? (
              <TypedAnswer q={q} value={v} onChange={set} error={!!problems[q.id]} />
            ) : (
              <ChoiceGrid
                label={q.label}
                testID={`ch-${q.id}`}
                multi={q.kind === 'multi'}
                items={options}
                columns={q.id === 'fitzpatrick' ? 6 : undefined}
                wide={q.kind === 'multi' && options.length > 4 ? q.none : undefined}
                value={typeof v === 'number' || v === undefined ? null : v}
                onPick={(c) => set(toggleAnswer(q, v, c))}
              />
            )}
            {q.other ? <OtherInput q={q} onAdd={(t) => set(addOther(q, v, t))} /> : null}
          </QuestionCard>
        );
      })}
    </View>
  );
}
