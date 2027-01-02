import { PhotoPreview, photoSource } from '@/components/images/PhotoViewer';
import { notify, success } from '@/lib/dialog';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { NoAccess } from '@/components/roles/Guard';
import { TabActions } from '@/components/base/TabActions';
import { MONO, Text } from '@/components/base/Text';
import {
  Button,
  Card,
  ListCard,
  Chip,
  Choices,
  Disclosure,
  Header,
  Muted,
  Screen,
  SectionTitle,
  Segmented,
} from '@/components/base/ui';
import { referenceArea, selectedName, type DatasetMode } from '@/lib/research/datasetNames';
import { colorSets } from '@/lib/research/colorDataset';
import { buildCsv, exportColorSets, exportDataset } from '@/lib/research/export';
import {
  canExportResearch,
  eligibleImages,
  EXPORT_BLOCKER_LABEL,
  exportBlockers,
  type ExportBlocker,
  IMAGE_TYPE_LABEL,
  trainingImages,
} from '@/lib/images/imageLabel';
import { formatAreaDisplay } from '@/lib/naming';
import { researchFilename, researchPhoto } from '@/lib/research/research';
import { useStore } from '@/lib/store';
import { features } from '@/lib/variant';
import { C, radius, space, T } from '@/theme';

export default function TechnicalDataset() {
  const { me, data } = useStore();
  // Bản thu thập mở ở mục đang có dữ liệu để tải: chỉ mới chụp, chưa gán nhãn thì mở thẳng Bộ 5 ảnh.
  const [kind, setKind] = useState<'color' | 'labels'>(() =>
    features.doctorExport && (!me || trainingImages(data, me).length > 0 || !colorSets(data, me.id).length)
      ? 'labels'
      : 'color',
  );
  const color = kind === 'color';
  const [subject, setSubject] = useState('all');
  const [mode, setMode] = useState<DatasetMode>('original');
  const [busy, setBusy] = useState(false);
  // Chặn bấm đúp trước khi trạng thái busy kịp vẽ lại (Stage 6).
  const running = useRef(false);
  if (!me) return <NoAccess />;
  const allowed = canExportResearch(me);
  const doctor = features.doctorExport && me.role === 'doctor';
  if (me.role !== 'admin' && !(doctor && allowed)) return <NoAccess />;
  // Bác sĩ tự hoàn tất ảnh nên cần biết ảnh còn thiếu gì. Ảnh hỗ trợ của bộ 5 ảnh không gán nhãn, không tính là thiếu.
  const missing = new Map<ExportBlocker, number>();
  if (doctor && !color)
    for (const im of data.images) {
      const why = exportBlockers(
        im,
        data.patients.find((p) => p.id === im.patientId),
      ).filter((x) => x === 'no_consent' || x === 'awaiting_label' || x === 'quality_fail');
      if (im.setRole !== 'supporting') why.forEach((x) => missing.set(x, (missing.get(x) ?? 0) + 1));
    }
  const sets = color ? colorSets(data, me.id) : [];
  const eligible = color ? sets.flatMap((s) => s.images) : trainingImages(data, me);
  const readyCount = color || allowed ? eligible.length : eligibleImages(data).length;
  const subjects = [...new Set(eligible.map((im) => data.patients.find((p) => p.id === im.patientId)!.researchCode!))];
  const selected = sets.filter((s) => subject === 'all' || subject === s.subject);
  const filtered = eligible.filter(
    (im) => subject === 'all' || data.patients.find((p) => p.id === im.patientId)?.researchCode === subject,
  );
  const shown = color ? filtered : filtered.filter((im) => selectedName(data, im, mode));
  const titleOf = (im: (typeof shown)[number]) =>
    color
      ? `Bộ ${selected.findIndex((s) => s.id === im.captureSetId) + 1} · Ảnh ${im.setSeq}/5`
      : researchFilename(data, im, mode);
  // Lọc theo cách đặt tên có thể cho 0 kết quả. Vẫn phải đổi được cách đặt tên.
  const blocked = !allowed
    ? 'Tài khoản chưa có quyền xuất. Mở menu để xem quyền của tài khoản.'
    : !filtered.length && subject !== 'all' && subjects.length
      ? 'Mã đã chọn không còn ảnh đủ điều kiện. Chọn lại mã nghiên cứu.'
      : !filtered.length
        ? color
          ? features.consent
            ? 'Cần đủ 5 ảnh có tem và có đồng ý nghiên cứu.'
            : 'Cần đủ 5 ảnh có tem.'
          : !data.images.length
            ? doctor
              ? 'Chưa có ảnh. Hãy chụp ảnh và xác nhận nhãn.'
              : 'Chưa có ảnh nào. Xem điều kiện xuất bên dưới.'
            : 'Chưa có ảnh phù hợp. Xem điều kiện xuất bên dưới.'
        : !shown.length
          ? 'Chọn cách đặt tên khác để tìm ảnh.'
          : undefined;
  const download = async () => {
    if (running.current || blocked) return;
    running.current = true;
    setBusy(true);
    try {
      const result = color
        ? await exportColorSets(
            data,
            selected.map((s) => s.id),
            me.id,
          )
        : await exportDataset(data, shown, me.id, mode);
      success('Đã xuất dữ liệu', `${result.count} ảnh. ${result.location}`);
    } catch (e) {
      notify('Chưa xuất được dữ liệu', e instanceof Error ? e.message : String(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return (
    <Screen
      rememberScroll="dataset"
      header={
        <Header
          title="Dữ liệu"
          rightInline
          right={
            doctor ? undefined : (
              <TabActions
                topic="dataset"
                title="Dữ liệu"
                label="Thao tác khác trong mục Dữ liệu"
                testID="menu-du-lieu"
                items={[
                  {
                    label: 'Quyền xuất của tài khoản này',
                    icon: 'key-outline',
                    testID: 'quyen-xuat',
                    onPress: () => router.push({ pathname: '/admin-account/[id]', params: { id: me.id } }),
                  },
                ]}
              />
            )
          }
        />
      }
    >
      <Segmented<'color' | 'labels'>
        value={kind}
        onChange={(v) => {
          setKind(v);
          setSubject('all');
        }}
        options={[
          { value: 'color', label: 'Bộ 5 ảnh' },
          { value: 'labels', label: 'Có nhãn' },
        ]}
      />
      <Card>
        {(!color || allowed) && (
          <Text testID="so-anh-du-dieu-kien" style={{ fontSize: T.titleL, fontWeight: '700', color: C.text }}>
            {color ? `${selected.length} bộ · ${shown.length} ảnh` : `${readyCount} ảnh đủ điều kiện xuất`}
          </Text>
        )}
        {!!blocked && (
          <Text testID="ly-do-chua-xuat" style={{ color: C.textBody }}>
            {blocked}
          </Text>
        )}
        {missing.size > 0 && (
          <View testID="anh-con-thieu" style={{ gap: space.xs }}>
            <Text style={{ color: C.text, fontWeight: '600' }}>Ảnh chưa xuất được</Text>
            {[...missing].map(([why, n]) => (
              <Muted key={why}>{`${EXPORT_BLOCKER_LABEL[why]}: ${n} ảnh`}</Muted>
            ))}
          </View>
        )}
        {allowed && subjects.length > 0 && (
          <>
            <Text style={{ fontWeight: '700', color: C.text }}>Mã nghiên cứu</Text>
            <Choices
              value={subject}
              onChange={setSubject}
              options={[{ value: 'all', label: 'Tất cả' }, ...subjects.map((value) => ({ value, label: value }))]}
            />
          </>
        )}
        {!color && allowed && filtered.length > 0 && (
          <>
            <Text style={{ fontWeight: '700', color: C.text }}>Tên ảnh khi xuất</Text>
            <Choices<DatasetMode>
              value={mode}
              onChange={setMode}
              options={[
                { value: 'original', label: 'Tên gốc' },
                { value: 'area', label: 'Diện tích' },
                { value: 'assessment', label: 'Tình trạng' },
                { value: 'all', label: 'Cả ba' },
              ]}
            />
            {mode === 'all' && <Muted>Tệp ZIP có thể chứa ba bản của mỗi ảnh.</Muted>}
            {mode === 'area' && <Muted>Chỉ xuất ảnh có diện tích đã xác nhận.</Muted>}
            {mode === 'assessment' && <Muted>Chỉ xuất ảnh có phiếu đánh giá còn hiệu lực.</Muted>}
          </>
        )}
        <Button
          label={color ? 'Tải bộ ảnh' : 'Tải bộ dữ liệu'}
          icon="download-outline"
          disabled={!!blocked}
          loading={busy}
          onPress={download}
        />
        {allowed && (
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Tài khoản có quyền xuất" tone="green" icon="checkmark" />
          </View>
        )}
        {color && (
          <Muted>
            Gồm cả bộ chưa có phiếu đánh giá. Mỗi bộ có 5 ảnh chưa chỉnh màu. Mỗi ảnh có dữ liệu tem riêng, kể cả ảnh bổ
            sung và ảnh chụp từng phần.
          </Muted>
        )}
      </Card>
      <ListCard>
        <Disclosure icon="shield-checkmark-outline" title="Điều kiện và bảo vệ dữ liệu">
          {color ? (
            <Muted>
              {features.consent ? 'Chỉ xuất bộ ảnh của bệnh nhân đã đồng ý nghiên cứu. ' : ''}Cả bộ bị bỏ nếu thiếu ảnh,
              thiếu tem, hoặc có ảnh bị loại, không đạt, đang chờ chụp lại. Không cần nhãn hay phiếu đánh giá.
            </Muted>
          ) : (
            <Muted>
              {features.consent
                ? 'Chỉ xuất ảnh đã xác nhận nhãn, chất lượng Đạt, còn sử dụng và có đồng ý của bệnh nhân.'
                : 'Chỉ xuất ảnh đã xác nhận nhãn, chất lượng Đạt và còn sử dụng.'}
            </Muted>
          )}
          <Muted>Tệp dùng mã nghiên cứu. Không có họ tên, số điện thoại, năm sinh hay hồ sơ lâm sàng.</Muted>
          <Muted>Ảnh trong tệp đã bỏ thông tin ẩn như thời gian, nơi chụp. Ảnh gốc giữ nguyên.</Muted>
        </Disclosure>
        {color ? (
          <Disclosure icon="document-text-outline" title="Nội dung tệp ZIP" summary="5 cặp PNG và JSON mỗi bộ">
            <Muted>
              manifest.json liệt kê các cặp ảnh và dữ liệu tem. Mỗi thư mục có ảnh 01 đến 05 theo thứ tự chụp. Ảnh cũ
              thiếu mẫu RGB được đánh dấu để lấy mẫu lại từ vị trí tem.
            </Muted>
          </Disclosure>
        ) : (
          <Disclosure
            icon="document-text-outline"
            title="Nội dung tệp ZIP"
            summary="Ảnh PNG, labels.csv và labels.json"
          >
            <Muted>
              Nhãn gồm đường viền, 5 đặc tính và dự đoán gốc của AI. Ảnh của một bệnh nhân luôn thuộc cùng một tập huấn
              luyện, xác thực hoặc kiểm thử.
            </Muted>
            <Text style={{ color: C.text, fontWeight: '600' }}>Bốn dòng đầu của labels.csv</Text>
            {/* Mỗi dòng CSV giữ nguyên trên một dòng, cuộn ngang trong khối thay vì bẻ giữa tên tệp (A22). */}
            <ScrollView
              horizontal
              style={{ backgroundColor: C.surfaceMuted, borderRadius: radius.s }}
              contentContainerStyle={{ padding: space.s }}
            >
              <Text selectable style={{ fontFamily: MONO, fontSize: T.caption, color: C.text }}>
                {buildCsv(data, shown, mode).split('\n').slice(0, 4).join('\n')}
              </Text>
            </ScrollView>
            <View style={{ height: space.s }} />
          </Disclosure>
        )}
      </ListCard>
      {shown.length > 0 && (
        <SectionTitle right={<Text style={{ color: C.textSoft, fontSize: T.small }}>{`${shown.length} ảnh`}</Text>}>
          Ảnh sẽ xuất
        </SectionTitle>
      )}
      {/* Lưới 2 cột ảnh vuông như danh sách ảnh của bác sĩ (V25); tên tệp đầy đủ vẫn chọn sao chép được. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        {shown.map((im) => (
          <Card
            flat
            key={im.id}
            style={{ flexBasis: '45%', flexGrow: 1, maxWidth: 360, padding: space.s, gap: space.s }}
          >
            <PhotoPreview
              compact="grid"
              source={photoSource(researchPhoto(im))}
              title="Ảnh nghiên cứu"
              label={`Phóng to ảnh nghiên cứu ${titleOf(im)}`}
              testID="anh-nghien-cuu"
            />
            <Text style={{ fontSize: T.label, fontWeight: '700', color: C.text }}>
              {data.patients.find((p) => p.id === im.patientId)!.researchCode!}
            </Text>
            {color ? (
              <Text style={{ fontSize: T.small, color: C.textSoft }}>
                {im.capture?.framing?.stamps.length} tem ·{' '}
                {im.capture?.framing?.readings ? 'Có mẫu RGB' : 'Cần lấy mẫu lại'}
              </Text>
            ) : (
              <Text style={{ fontSize: T.small, color: C.textSoft }}>
                {im.label?.imageType ? IMAGE_TYPE_LABEL[im.label.imageType] : ''}
                {referenceArea(im) !== null ? ' · ' + formatAreaDisplay(referenceArea(im)) : ''}
              </Text>
            )}
            <Text selectable style={{ fontSize: T.caption, color: C.textSoft }}>
              {titleOf(im)}
            </Text>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
