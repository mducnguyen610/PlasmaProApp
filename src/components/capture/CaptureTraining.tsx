import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Text } from '@/components/Text';
import { Button, Header, Screen } from '@/components/ui';
import { captureUI, radius, space, stage, T } from '@/theme';
import { shotInstruction, stampRule } from '@/lib/capture/protocol';
import type { Edge } from '@/lib/capture/ghostFrame';
import { Grip, Motion, Placement } from './ShotGuide';

const moves = ['Sang phải', 'Xuống dưới', 'Sang trái', 'Lên trên'];
const arrows = ['arrow-forward','arrow-down','arrow-back','arrow-up'] as const;

export function DirectionPicker({ select }: { select:(edge:Edge)=>void }) {
  return <View style={{gap:space.m}}>
    <Text style={{color:stage.text,fontSize:T.titleM,fontWeight:'700'}}>Bạn sẽ dịch máy theo hướng nào?</Text>
    <Text style={{color:stage.textSoft}}>Bắt đầu ở một đầu vết thương. Chọn hướng đi tới đầu còn lại theo màn hình điện thoại.</Text>
    {arrows.map((icon,i)=><Pressable key={icon} accessibilityRole="button" accessibilityLabel={moves[i]}
      testID={'huong-quet-'+i} onPress={()=>select(i as Edge)}
      style={[captureUI.card,{flexDirection:'row',alignItems:'center',minHeight:captureUI.touch,gap:space.m}]}>
      <Ionicons name={icon} color={stage.accent} size={28}/>
      <Text style={{color:stage.text,fontWeight:'600'}}>{moves[i]}</Text>
    </Pressable>)}
    <Text style={{color:stage.textSoft}}>Từ phần 2, căn vùng chung theo dải ảnh mờ. Tạm dừng để đổi hướng.</Text>
  </View>;
}

const titles = ['Dán tem ngoài bờ', 'Cầm điện thoại', 'Tập chụp toàn vết', 'Tập chụp từng phần', 'Xử lý cảnh báo'];
const signals = [
  ['Đỏ', 'Chưa thể chụp. Làm theo hướng dẫn trong khung.', stage.red, 'close-circle'],
  ['Cam', 'Kiểm tra lại. Có thể bấm chụp tay nếu phù hợp.', stage.amber, 'alert-circle'],
  ['Xanh', 'Giữ yên 3 giây để máy tự chụp khi đang bật tự động.', stage.green, 'checkmark-circle'],
] as const;

export function CaptureTraining({ replay, close, done }: { replay:boolean; close:()=>void; done:()=>void }) {
  const [page, setPage] = useState(0);
  const [step, setStep] = useState(0);
  const [retry, setRetry] = useState(false);
  const whole = page===2, split = page===3, practice = whole || split;
  const hint = shotInstruction(split?'sections':'standard', step);
  const next = () => {
    if (practice && step<4) return setStep(step+1);
    if (page===4) return done();
    setStep(0); setPage(page+1);
  };
  const back = () => {
    if (!page || replay) return close();
    setStep(0); setRetry(false); setPage(page-1);
  };
  const copy = {color:stage.text,fontSize:T.body};
  return <Screen key={page} header={<Header back title={replay?'Ôn cách chụp':'Học cách chụp'} onBack={back} backLabel={replay?'Đóng':'Quay lại'}/>}
    footer={<View style={{gap:space.s}}>
      {page===4 && <Button variant="secondary" label="Bấm chụp ngay" onPress={()=>setRetry(true)}/>}
      <Button label={page===4?'Đưa tem vào khung':practice && step<4?'Thử ảnh '+(step+2):'Tiếp tục'} onPress={next}/>
    </View>}>
    <View key={page} testID={'hoc-chup-'+page} style={{gap:space.m}}>
      <Text style={{color:stage.accent,fontWeight:'600'}}>Bài {page+1}/5 · Mô phỏng, không lưu ảnh</Text>
      <View style={{flexDirection:'row',gap:space.xs}}>
        {titles.map((title,i)=><View key={title} style={{flex:1,height:space.xs,borderRadius:radius.m,backgroundColor:i<=page?stage.accent:stage.border}}/>)}
      </View>
      <Text accessibilityRole="header" style={{...copy,fontSize:T.titleM,fontWeight:'700'}}>{titles[page]}</Text>
      {page===0 && <>
        <View style={{gap:space.s}}>
          <Text testID="quy-tac-toan-vet" style={copy}><Text style={{...copy,fontWeight:'700'}}>Toàn vết. </Text>{stampRule.standard}</Text>
          <Text testID="quy-tac-tung-phan" style={copy}><Text style={{...copy,fontWeight:'700'}}>Từng phần. </Text>{stampRule.sections}</Text>
        </View>
        <Text style={copy}>Khi chụp toàn vết, giữ nguyên vị trí tem khi đổi góc chụp.</Text>
        <Placement split={false} index={0}/>
        <Text style={copy}>Khi chụp từng phần, dán tem dọc theo vết thương, tránh che bờ.</Text>
        <Placement split index={1}/>
        <Text style={{color:stage.textSoft}}>Mỗi tem phải thấy rõ viền trắng, cả 4 góc của tem và 9 ô màu. Hình chỉ minh họa cách dán.</Text>
      </>}
      {page===1 && <>
        <Grip tilt={false}/>
        <Text style={copy}>Cầm chắc hai cạnh bằng hai tay. Giữ điện thoại song song với vùng chụp. Dùng vòng tròn giữa khung để căn tâm.</Text>
        <Grip tilt/>
        <Text style={copy}>Khi đổi góc, dịch cả máy rồi nghiêng nhẹ ống kính về tâm. Tránh để tay che sáng.</Text>
      </>}
      {practice && <>
        {split?<Placement split index={step}/>:<Motion split={false} index={step}/>}
        <Text accessibilityLiveRegion="polite" style={{...copy,fontWeight:'700'}}>{whole?'Ảnh '+(step+1)+'/5 · ':''}{hint.title}</Text>
        <Text style={copy}>{split ? (step===0?'Lấy trọn bờ trái và đủ tem.':step===4?'Giữ vùng chung và lấy trọn bờ phải.':'Dịch máy sang phải. Giữ vùng tô sáng trong cả hai ảnh.') :
          step===0?'Chụp chính diện, lấy trọn bờ và đủ tem.':hint.detail + '. Xác nhận góc nếu máy yêu cầu.'}</Text>
        <Grip compact split={split} tilt={whole && step>0}/>
        {split && <Text style={{color:stage.textSoft}}>Ví dụ đi từ trái sang phải. Chọn hướng theo vết thương khi chụp thật.</Text>}
      </>}
      {page===4 && <>
        {signals.map(([name,label,color,icon])=><View key={name} style={{flexDirection:'row',gap:space.s}}>
          <Ionicons name={icon} size={22} color={color}/>
          <Text style={{...copy,flex:1}}><Text style={{color,fontWeight:'700'}}>{name}. </Text>{label}</Text>
        </View>)}
        <Text style={{...copy,fontWeight:'700'}}>Máy báo thiếu tem. Bạn làm gì?</Text>
        {retry && <Text accessibilityRole="alert" style={{color:stage.amber}}>Cần thấy đủ tem trước khi chụp. Hãy thử lại.</Text>}
      </>}
    </View>
  </Screen>;
}
