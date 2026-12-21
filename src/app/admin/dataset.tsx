import { PhotoPreview, photoSource } from '@/components/PhotoViewer';
import { notify, success } from '@/lib/dialog';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { NoAccess } from '@/components/Guard';
import { MONO, Text } from '@/components/Text';
import { Button, Card, Chip, Choices, Disclosure, Empty, Header, Muted, Notice, Screen, SectionTitle } from '@/components/ui';
import { referenceArea, selectedName, type DatasetMode } from '@/lib/datasetNames';
import { buildCsv, exportDataset } from '@/lib/export';
import { canExportResearch, eligibleImages, IMAGE_TYPE_LABEL, trainingImages } from '@/lib/imageLabel';
import { formatAreaDisplay } from '@/lib/naming';
import { researchFilename, researchPhoto } from '@/lib/research';
import { useStore } from '@/lib/store';
import { C, radius, typeScale, T } from '@/theme';

export default function TechnicalDataset() {
  const { me, data } = useStore();
  const [subject, setSubject] = useState('all');
  const [mode, setMode] = useState<DatasetMode>('original');
  const [busy, setBusy] = useState(false);
  // Chặn bấm đúp trước khi trạng thái busy kịp vẽ lại (Stage 6).
  const running = useRef(false);
  if (!me || me.role !== 'admin') return <NoAccess />;
  // 07/12/2026 (FR15, FR18): số ảnh đủ điều kiện là điều kiện của ẢNH (cùng quy tắc với màn Hình ảnh của bác sĩ và tệp xuất);
  // quyền xuất của TÀI KHOẢN xét riêng. Không có quyền thì vẫn thấy số ảnh đủ điều kiện nhưng không xem hay tải được ảnh.
  const readyCount = eligibleImages(data).length;
  const allowed = canExportResearch(me);
  const eligible = trainingImages(data, me);
  const subjects = [...new Set(eligible.map(im => data.patients.find(p => p.id === im.patientId)!.researchCode!))];
  const filtered = eligible.filter(im => subject === 'all' || data.patients.find(p => p.id === im.patientId)?.researchCode === subject);
  const shown = filtered.filter(im => selectedName(data, im, mode));
  // Q02 (Stage 6): bộ lọc và thẻ tải lên trên lưới ảnh; điều kiện tắt nút tải (chưa có quyền, không có ảnh) giữ nguyên.
  // Stage 9A (bố cục riêng Q02): một thẻ chính cho việc xuất: số ảnh sẵn sàng, trạng thái quyền, chọn mã nghiên cứu, nút tải và
  // nội dung tệp ZIP ngay dưới nút. Hai câu về bảo vệ dữ liệu gom vào một khung có biểu tượng khiên ngay dưới thẻ, không bỏ câu nào.
  const download = async () => {
    if (running.current) return;
    running.current = true; setBusy(true);
    try { const result = await exportDataset(data, shown, me.id, mode); success('Đã xuất dữ liệu', result.count + ' ảnh · ' + result.location); }
    catch(e) { notify('Chưa xuất được dữ liệu', String(e)); }
    finally { running.current = false; setBusy(false); }
  };
  return <Screen header={<Header home="/admin" title="Dữ liệu" />}>
    <Card hero>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Text testID="so-anh-du-dieu-kien" style={{ flex: 1, minWidth: 160, fontSize: typeScale.sectionTitle.size, fontWeight: '700', color: C.navy }}>{readyCount} ảnh đủ điều kiện xuất</Text>
        <Chip label={allowed ? 'Tài khoản có quyền xuất' : 'Tài khoản chưa có quyền xuất'} tone={allowed ? 'green' : 'amber'} />
      </View>
      <Text style={{ fontWeight: '700', color: C.text }}>Tải dữ liệu theo bộ lọc</Text>
      <Choices value={subject} onChange={setSubject} options={[{ value: 'all', label: 'Tất cả' }, ...subjects.map(value => ({ value, label: value }))]} />
      <Text style={{ fontWeight: '700', color: C.text }}>Tên ảnh khi xuất</Text>
      <Choices<DatasetMode> value={mode} onChange={setMode} options={[
        { value: 'original', label: 'Tên gốc' }, { value: 'area', label: 'Diện tích' },
        { value: 'assessment', label: 'Tình trạng' }, { value: 'all', label: 'Cả ba' },
      ]} />
      {mode === 'all' && <Muted>ZIP có thể chứa ba bản của mỗi ảnh. Kho ảnh trong ứng dụng vẫn giữ một bản.</Muted>}
      {mode === 'area' && <Muted>Chỉ gồm ảnh có diện tích đã xác nhận.</Muted>}
      {mode === 'assessment' && <Muted>Chỉ gồm ảnh có phiếu đã xác nhận còn hiệu lực và có tiêu chí mã hóa được.</Muted>}
      <Text style={{ color: C.textBody }}>{shown.length} ảnh phù hợp với bộ lọc</Text>
      <Button label="Tải bộ dữ liệu" icon="download-outline" disabled={!shown.length || !allowed} loading={busy} onPress={download}
        reason={!allowed ? "Tài khoản chưa được cấp quyền xuất dữ liệu nghiên cứu." : "Không có ảnh nào khớp bộ lọc."} />
      {!allowed && readyCount > 0 ? <Muted>{readyCount} ảnh đủ điều kiện xuất đang chờ tài khoản được cấp quyền.</Muted> : null}
      <Muted>Tệp ZIP gồm ảnh PNG và hai tệp nhãn (labels.csv, labels.json). Nhãn gồm đường viền, 5 đặc tính và dự đoán gốc của AI.</Muted>
      <Muted>Ảnh của cùng một bệnh nhân luôn thuộc cùng một tập dữ liệu huấn luyện, xác thực hoặc kiểm thử.</Muted>
      {/* Stage 6: bản xem trước là thông tin tham khảo nên thu gọn. */}
      <Disclosure icon="document-text-outline" title="Xem trước labels.csv" summary="4 dòng đầu">
        {/* Mỗi dòng CSV giữ nguyên trên một dòng, cuộn ngang trong khối thay vì bẻ giữa tên tệp (A22). */}
        <ScrollView horizontal style={{ backgroundColor: C.surfaceMuted, borderRadius: radius.s }} contentContainerStyle={{ padding: 10 }}>
          <Text selectable style={{ fontFamily: MONO, fontSize: T.caption, color: C.text }}>{buildCsv(data, shown, mode).split('\n').slice(0, 4).join('\n')}</Text>
        </ScrollView>
      </Disclosure>
    </Card>
    <Notice tone="gray" icon="shield-checkmark-outline">{'Chỉ gồm ảnh có nhãn đã xác nhận, chất lượng Đạt, không đánh dấu Không sử dụng và bệnh nhân đồng ý dùng dữ liệu. Dùng mã nghiên cứu, không có họ tên, số điện thoại, năm sinh, hồ sơ lâm sàng; tuổi theo nhóm 10 năm.\nẢnh trong ZIP đã bỏ metadata, ảnh gốc giữ nguyên.'}</Notice>
    <SectionTitle right={<Text style={{ color: C.textSoft, fontSize: T.small }}>{`${shown.length} ảnh`}</Text>}>Bộ ảnh đã xác nhận nhãn</SectionTitle>
    {shown.length === 0 && <Empty text={filtered.length ? 'Không có ảnh phù hợp. Chọn kiểu xuất khác.' : me.researchAccess ? 'Chưa có ảnh đủ điều kiện. Bác sĩ cần gán đủ nhãn và bấm Xác nhận nhãn.' : 'Quản trị cần cấp quyền nghiên cứu cho tài khoản này.'} />}
    {/* Lưới 2 cột ảnh vuông như danh sách ảnh của bác sĩ (V25); tên tệp đầy đủ vẫn chọn sao chép được. */}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {shown.map(im => <Card key={im.id} style={{ flexBasis: '45%', flexGrow: 1, maxWidth: 360, padding: 10, gap: 6 }}>
        <PhotoPreview compact="grid" source={photoSource(researchPhoto(im))} title="Ảnh nghiên cứu"
          label={`Phóng to ảnh nghiên cứu ${researchFilename(data, im, mode)}`} testID="anh-nghien-cuu" />
        <Text style={{ fontSize: T.label, fontWeight: '700', color: C.text }}>{data.patients.find(p => p.id === im.patientId)!.researchCode!}</Text>
        <Text style={{ fontSize: T.small, color: C.textSoft }}>{im.label?.imageType ? IMAGE_TYPE_LABEL[im.label.imageType] : ''}{referenceArea(im) !== null ? ' · ' + formatAreaDisplay(referenceArea(im)) : ''}</Text>
        <Text selectable style={{ fontSize: T.caption, color: C.textFaint }}>{researchFilename(data, im, mode)}</Text>
      </Card>)}
    </View>
  </Screen>;
}

