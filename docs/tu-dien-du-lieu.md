# Từ điển dữ liệu

Tệp này sinh từ mã nguồn bằng `node scripts/cong-cu/tao-tu-dien.ts`, không sửa tay. Mỗi gói xuất có `datapackage.json` mang cùng nội dung ở dạng máy đọc được, theo Data Package và Table Schema của Frictionless (https://datapackage.org).

- Trống hoặc `null` là chưa ghi, không phải 0.
- Mốc thời gian là số ngày so với ngày bắt đầu theo dõi vết. Gói không có ngày thật.
- Tọa độ là 0..1 theo ảnh.
- Các bảng của cơ sở dữ liệu máy chủ: xem [server/README.md](../server/README.md).

## labels.csv: Ảnh và nhãn

Mỗi dòng một ảnh đã được bác sĩ xác nhận nhãn. Khóa: `image_id`.

| Cột | Kiểu | Đơn vị | Nghĩa |
| --- | --- | --- | --- |
| `image_id` | chữ |  | Mã ảnh. Khóa của ảnh trong gói. |
| `filename` | chữ |  | Tên tệp ảnh. Nằm trong images/, hoặc original/ khi xuất cả ba kiểu tên. |
| `subject_code` | chữ |  | Mã người bệnh nghiên cứu. Không suy ngược ra mã hồ sơ. |
| `wound_code` | chữ |  | Mã vết. Duy nhất trong một người bệnh. |
| `split` | chữ |  | Tập dữ liệu. Chia theo người bệnh, mọi ảnh của một người nằm trong một tập. `train` Huấn luyện; `val` Kiểm định; `test` Kiểm tra. |
| `age_group` | chữ |  | Nhóm tuổi. Nhóm 10 năm tại lúc chụp. Từ 90 tuổi gộp thành 90+. |
| `image_type` | chữ |  | Loại ảnh. `baseline` Ảnh ban đầu; `follow_up` Ảnh theo dõi trong điều trị; `post_session` Ảnh sau điều trị; `data_collection` Ảnh thu thập dữ liệu. |
| `label_state` | chữ |  | Trạng thái nhãn. Gói chỉ có ảnh đã xác nhận nhãn. `confirmed` Đã xác nhận. |
| `confidence` | chữ |  | Mức tin cậy của nhãn. `certain` Chắc chắn; `uncertain` Không chắc. |
| `quality` | chữ |  | Chất lượng ảnh. Gói chỉ có ảnh Đạt. `pass` Đạt. |
| `granulation` | chữ |  | Mô hạt. Bác sĩ đánh giá trên ảnh. `none` Không có; `low` Thấp; `medium` Trung bình; `high` Cao. |
| `necrosis` | chữ |  | Mô hoại tử. Bác sĩ đánh giá trên ảnh. `none` Không có; `low` Thấp; `medium` Trung bình; `high` Cao. |
| `exudate` | chữ |  | Dịch tiết. Bác sĩ đánh giá trên ảnh. `none` Không có; `low` Thấp; `medium` Trung bình; `high` Cao. |
| `periwound` | chữ |  | Da quanh vết. Bác sĩ đánh giá trên ảnh. `none` Không có; `low` Thấp; `medium` Trung bình; `high` Cao. |
| `infection` | chữ |  | Dấu hiệu nhiễm khuẩn. Bác sĩ đánh giá trên ảnh. `none` Không có; `low` Thấp; `medium` Trung bình; `high` Cao. |
| `area_cm2` | số | cm² | Diện tích tham chiếu. Bác sĩ đo và xác nhận. Trống khi chỉ có ước tính theo tem. Từ 0. |
| `days_since_start` | số nguyên | ngày | Ngày chụp. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `capture_order` | số nguyên |  | Thứ tự chụp trong vết. 1 là ảnh đầu. Đếm cả ảnh không có trong gói. |
| `after_session` | số nguyên |  | Chụp sau phiên điều trị. `0` Không; `1` Có. |
| `plan_version` | số nguyên |  | Phiên bản phác đồ của phiên trước ảnh. |
| `assessment_scale` | chữ |  | Thang chấm điểm ảnh. revPWAT-2013-v2.0, hoặc legacy_catalog với phiếu cũ không có điểm. |
| `pwat_status` | chữ |  | Trạng thái chấm PWAT. `complete` Đủ 8 mục; `incomplete` Thiếu mục nên không có tổng. |
| `pwat_total` | số nguyên | điểm | Tổng điểm PWAT. Từ 0 đến 32. |
| `pwat_size` | số nguyên | điểm | PWAT: Kích thước vết thương. `0` Đã đóng hoặc gần đóng (< 0,3 cm²); `1` 0,3 đến 2,0 cm²; `2` 2,0 đến 10,0 cm²; `3` 10,0 đến 20,0 cm²; `4` Trên 20,0 cm². |
| `pwat_depth` | số nguyên | điểm | PWAT: Độ sâu ước lượng. `0` Đã lành hoặc gần đóng (< 0,3 cm²); `1` Tổn thương toàn bộ bề dày da; `2` Không xác định được vì phần lớn nền bị giả mạc vàng hoặc vảy đen che phủ; `3` Toàn bộ bề dày, lan tới các lớp mô bên dưới; `4` Thấy gân, bao khớp hoặc xương ở nền vết thương. |
| `pwat_necroticTissueType` | số nguyên | điểm | PWAT: Loại mô hoại tử. `0` Không thấy mô hoại tử, hoặc đã đóng hoặc gần đóng (< 0,3 cm²); `1` Phần lớn (> 50%) là giả mạc mỏng màu trắng xám hoặc vàng; `2` Phần lớn là giả mạc dày màu trắng vàng hoặc fibrin; `3` Phần lớn là mô mất sức sống màu trắng xám hoặc vảy; `4` Phần lớn là vảy cứng màu xám đến đen. |
| `pwat_necroticTissueAmount` | số nguyên | điểm | PWAT: Tỷ lệ mô hoại tử. `0` Không thấy ở vết thương hở, hoặc đã đóng hoặc gần đóng (< 0,3 cm²); `1` Dưới 25% nền vết thương; `2` 25% đến 50% nền vết thương; `3` Trên 50% và dưới 75% nền vết thương; `4` 75% đến 100% nền vết thương. |
| `pwat_granulationTissueType` | số nguyên | điểm | PWAT: Chất lượng mô hạt. `0` Đã đóng hoặc gần đóng (< 0,3 cm²); `1` Phần lớn (> 50%) đỏ tươi, đều, trông khỏe mạnh; `2` Phần lớn không khỏe: nhợt, xỉn, sẫm màu hoặc tăng sinh quá mức; `3` Phần lớn tổn thương, dễ chảy máu (bở), đang thoái hóa; `4` Không có mô hạt ở nền vết thương (toàn bộ là mô hoại tử). |
| `pwat_granulationTissueAmount` | số nguyên | điểm | PWAT: Tỷ lệ mô hạt. `0` Đã đóng hoặc gần đóng (< 0,3 cm²); `1` 75% đến 100% nền vết thương; `2` Trên 50% và dưới 75% nền vết thương; `3` 25% đến 50% nền vết thương; `4` Dưới 25% nền vết thương. |
| `pwat_edges` | số nguyên | điểm | PWAT: Bờ vết thương. `0` Đã đóng hoặc gần đóng (< 0,3 cm²), hoặc bờ mờ, không thấy rõ do đã biểu mô hóa; `1` Phần lớn (> 50%) dính liền, có viền biểu mô đang tiến vào; `2` Phần lớn dính liền, ngang mặt nền, không tiến vào; `3` Phần lớn không dính và/hoặc có hốc dưới bờ; `4` Phần lớn cuộn mép, dày lên hoặc xơ hóa (không tính chai). |
| `pwat_periwoundSkinViability` | số nguyên | điểm | PWAT: Tình trạng da quanh vết thương. `0` Không có yếu tố bất thường; `1` 1 yếu tố; `2` 2 đến 3 yếu tố; `3` 4 đến 5 yếu tố; `4` Từ 6 yếu tố trở lên. |
| `pwat_skin_factors` | chữ |  | PWAT: yếu tố da quanh vết. Nhiều mã nối bằng dấu \|. |
| `capture_set_id` | chữ |  | Mã bộ ảnh. Ảnh cùng một lần chụp. Trống khi ảnh lưu lẻ. |
| `set_seq` | số nguyên |  | Thứ tự trong bộ ảnh. Từ 1 đến 5. |
| `image_role` | chữ |  | Vai trò trong bộ ảnh. `representative` Ảnh đại diện, có nhãn và số đo; `supporting` Ảnh hỗ trợ. |
| `criteria_version` | chữ |  | Phiên bản danh mục tiêu chí. Tên hiển thị. Số phiên bản ở assessment_codes.catalog_version. Trống khi ảnh chưa có phiếu còn hiệu lực. |
| `capture_mode` | chữ |  | Chế độ chụp. `standard` Vừa khung; `large` Vết lớn; `sections` Từng phần; `planes` Hai mặt. |
| `stamp_count` | số nguyên |  | Số tem 15 mm thấy trong ảnh. |
| `stamp_estimate_cm2` | số | cm² | Diện tích ước tính theo tem. Chưa kiểm chứng, không phải số đo tham chiếu. |
| `stamp_confirmed` | số nguyên |  | Bác sĩ nhận ước tính theo tem. `0` Không; `1` Có. |
| `stamp_comparison_cm2` | chữ |  | Diện tích theo các tem đối chiếu. Đơn vị cm², nối bằng dấu \|. |
| `check_distance_cm` | số | cm | Độ dài đoạn đối chiếu. |
| `area_method` | chữ |  | Cách đo diện tích tham chiếu. `ruler_on_wound` Thước đo trên vết thương; `photo_software` Phần mềm đo trên ảnh; `ar_estimate` Ước lượng AR được bác sĩ nhận; `stamp_estimate` Ước tính theo tem; `other` Cách khác, bác sĩ ghi bằng chữ (không xuất nguyên văn); `not_recorded` Có số đo nhưng không ghi cách đo. |
| `device_platform` | chữ |  | Hệ điều hành máy chụp. |
| `device_model` | chữ |  | Dòng máy chụp. |
| `device_os_version` | chữ |  | Phiên bản hệ điều hành. |
| `shot_view` | chữ |  | Góc chụp trong bộ ảnh. Chính diện, Từ trái, Từ phải, Từ trên, Từ dưới; bộ hai mặt ghi Toàn cảnh, Mặt 1, Mặt 2. Trống khi không xác định. Không suy từ số thứ tự ảnh. |
| `head_angle_deg` | số | độ | Hướng cơ thể trên ảnh. 0 là phía trên ảnh, tăng theo chiều kim đồng hồ. Đọc cùng head_reference. Trống khi chưa xác định. |
| `head_reference` | chữ |  | Mốc của head_angle_deg. Phần cơ thể mà hướng chỉ về, chọn theo vị trí vết. Ảnh lưu trước 02/01/2027 luôn là head. `head` Đầu; `vertex` Đỉnh đầu; `shoulder` Vai; `elbow` Khuỷu tay; `wrist` Cổ tay; `hip` Hông; `knee` Đầu gối; `heel` Gót chân. |
| `head_source` | chữ |  | Cách xác định hướng. `doctor` Bác sĩ chọn; `previous_confirmed` Bác sĩ xác nhận gợi ý từ ảnh trước; `stamp` Suy từ chiều của tem, bác sĩ không chọn trên ảnh này. |

## patients.csv: Người bệnh

Mỗi dòng một người bệnh có ảnh trong gói. Khóa: `subject_code`.

| Cột | Kiểu | Đơn vị | Nghĩa |
| --- | --- | --- | --- |
| `subject_code` | chữ |  | Mã người bệnh nghiên cứu. Không suy ngược ra mã hồ sơ. |
| `age_group` | chữ |  | Nhóm tuổi. Nhóm 10 năm tại ảnh cuối trong gói. Từ 90 tuổi gộp thành 90+. |
| `sex` | chữ |  | Giới tính. `male` Nam; `female` Nữ. |
| `comorbidity` | chữ |  | Bệnh kèm theo. Nhiều lựa chọn nối bằng dấu \|. none: Không có; diabetes: Đái tháo đường; pad: Bệnh mạch chi; kidney: Suy thận; cancer: Ung thư; malnutrition: Suy dinh dưỡng; immunodeficiency: Suy giảm miễn dịch; other: Khác (bác sĩ tự nhập, không xuất chữ). `unable`: không đánh giá được. |
| `medication` | chữ |  | Thuốc đang dùng. Nhiều lựa chọn nối bằng dấu \|. none: Không có; corticosteroid: Corticoid; anticoagulant: Chống đông; immunosuppressant: Ức chế miễn dịch; other: Khác (bác sĩ tự nhập, không xuất chữ). `unable`: không đánh giá được. |
| `dialysis` | chữ |  | Lọc máu. `no` Không; `yes` Có. `unable`: không đánh giá được. |
| `mobility` | chữ |  | Đi lại. `walking` Tự đi; `wheelchair` Xe lăn; `bedbound` Nằm giường. |
| `smoking` | chữ |  | Hút thuốc. `never` Không; `former` Đã bỏ; `current` Đang hút. `unable`: không đánh giá được. |
| `fitzpatrick` | chữ |  | Màu da (Fitzpatrick). `1` I; `2` II; `3` III; `4` IV; `5` V; `6` VI. `unable`: không đánh giá được. |
| `implant` | chữ |  | Máy tạo nhịp hoặc máy điện cấy. `no` Không; `yes` Có. `unable`: không đánh giá được. |

## wounds.csv: Vết thương

Mỗi dòng một vết có ảnh trong gói, kèm kết cục đến lúc xuất. Khóa: `subject_code`, `wound_code`.

| Cột | Kiểu | Đơn vị | Nghĩa |
| --- | --- | --- | --- |
| `subject_code` | chữ |  | Mã người bệnh nghiên cứu. Không suy ngược ra mã hồ sơ. |
| `wound_code` | chữ |  | Mã vết. Duy nhất trong một người bệnh. |
| `cause_group` | chữ |  | Nhóm nguyên nhân. `trauma` Chấn thương; `surgical` Phẫu thuật hoặc thủ thuật; `pressure` Tì đè; `diabetic` Liên quan đái tháo đường; `vascular` Bệnh lý mạch máu; `burn` Bỏng; `other_cause` Nguyên nhân khác; `unknown_cause` Chưa xác định. |
| `cause_subtype` | chữ |  | Nguyên nhân cụ thể. `blunt` Va đập; `abrasion` Trầy xước; `laceration` Vết cắt; `penetrating` Vết đâm xuyên; `trauma_other` Chấn thương khác; `incision` Vết mổ; `post_procedure` Sau thủ thuật; `dehisced_incision` Vết mổ chậm liền; `sustained_pressure` Áp lực kéo dài; `pressure_shear` Áp lực kết hợp lực trượt; `pressure_mechanism_unknown` Chưa xác định cơ chế; `diabetic_foot_ulcer` Loét bàn chân liên quan đái tháo đường; `diabetic_unspecified` Chưa phân loại chi tiết; `venous` Suy tĩnh mạch; `arterial` Thiếu máu động mạch; `mixed_vascular` Phối hợp động mạch và tĩnh mạch; `thermal_burn` Bỏng nhiệt; `chemical_burn` Bỏng hóa chất; `electrical_burn` Bỏng điện; `vasculitis` Viêm mạch; `malignancy` Liên quan khối u; `other_specified` Nguyên nhân khác. |
| `body_region` | chữ |  | Vùng cơ thể. `head_neck` Đầu và cổ; `trunk` Thân mình; `upper_limb` Chi trên; `lower_limb` Chi dưới; `other` Khác. |
| `body_site` | chữ |  | Vị trí. `head` Đầu; `face` Mặt; `neck` Cổ; `occiput` Chẩm; `head_neck_other` Vị trí khác; `chest` Ngực; `abdomen` Bụng; `back` Lưng; `buttock` Mông; `sacrococcygeal` Vùng cùng cụt; `scapula` Vùng bả vai; `lumbar` Vùng thắt lưng; `ischial` Vùng ụ ngồi; `groin` Bẹn; `perineum` Tầng sinh môn; `trunk_other` Vị trí khác; `shoulder` Vai; `upper_arm` Cánh tay; `elbow` Khuỷu tay; `forearm` Cẳng tay; `wrist` Cổ tay; `hand` Bàn tay; `finger` Ngón tay; `hand_dorsum` Mu bàn tay; `palm` Lòng bàn tay; `finger_web` Kẽ ngón tay; `axilla` Nách; `upper_stump` Mỏm cụt; `upper_limb_other` Vị trí khác; `thigh` Đùi; `knee` Đầu gối; `lower_leg` Cẳng chân; `ankle` Mắt cá; `heel` Gót chân; `foot` Bàn chân; `toe` Ngón chân; `foot_dorsum` Mu bàn chân; `sole` Lòng bàn chân; `foot_medial` Bờ trong bàn chân; `foot_lateral` Bờ ngoài bàn chân; `toe_web` Kẽ ngón chân; `trochanter` Mấu chuyển lớn; `popliteal` Khoeo; `lower_stump` Mỏm cụt; `lower_limb_other` Vị trí khác; `other_site` Vị trí khác; `unknown_site` Chưa xác định. |
| `body_side` | chữ |  | Bên. `left` Trái; `right` Phải; `midline` Đường giữa; `not_applicable` Không áp dụng. |
| `body_surface` | chữ |  | Mặt của đoạn chi. Chỉ ghi cho vai đến cổ tay và đùi đến mắt cá. Trống: không áp dụng hoặc vết ghi trước khi có trường này. `front` Trước; `back` Sau; `medial` Trong; `lateral` Ngoài. |
| `body_digit` | chữ |  | Ngón số (1 cái đến 5 út). Chỉ ghi cho ngón tay, ngón chân. Trống: không áp dụng hoặc vết ghi trước khi có trường này. `1` 1; `2` 2; `3` 3; `4` 4; `5` 5. |
| `onset_day` | số nguyên | ngày | Ngày xuất hiện vết. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `status` | chữ |  | Trạng thái vết. `active` Đang điều trị; `paused` Tạm dừng; `awaiting_closure` Chờ xác nhận liền; `follow_up` Đã liền, đang theo dõi; `closed` Kết thúc. |
| `closure_first_day` | số nguyên | ngày | Ngày kiểm tra liền lần đầu. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `closure_confirmed_day` | số nguyên | ngày | Ngày xác nhận liền. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `recurrent` | chữ |  | Vết tái phát. `no` Không; `yes` Có. `unable`: không đánh giá được. |
| `foot_site` | chữ |  | Vị trí trên bàn chân. `forefoot` Phần trước; `mid_hind` Giữa hoặc sau. `unable`: không đánh giá được. |
| `foot_pulse` | chữ |  | Mạch mu chân, chày sau. `present` Bắt được ít nhất một; `absent` Không bắt được. `unable`: không đánh giá được. |
| `protective_sensation` | chữ |  | Cảm giác bảo vệ. `intact` Còn; `lost` Mất. `unable`: không đánh giá được. |
| `pressure_stage` | chữ |  | Giai đoạn loét tì đè. `1` Giai đoạn 1; `2` Giai đoạn 2; `3` Giai đoạn 3; `4` Giai đoạn 4; `unstageable` Không phân độ được; `dti` Tổn thương mô sâu. `unable`: không đánh giá được. |
| `abi` | số |  | Chỉ số ABI. Từ 0 đến 3. `unable`: không đánh giá được. |
| `compression` | chữ |  | Đang băng ép. `no` Không; `yes` Có. |
| `surgery_day` | số nguyên | ngày | Ngày mổ. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. `unable`: không đánh giá được. |
| `burn_depth` | chữ |  | Độ sâu bỏng. `superficial` Độ 1; `partial_superficial` Độ 2 nông; `partial_deep` Độ 2 sâu; `full` Độ 3. `unable`: không đánh giá được. |
| `burn_tbsa` | số | % cơ thể | Diện tích bỏng. Từ 0 đến 100. `unable`: không đánh giá được. |
| `events` | chữ |  | Biến cố đến nay. Nhiều lựa chọn nối bằng dấu \|. none: Không có; recurrence: Tái phát; amputation_minor: Cắt cụt dưới cổ chân; amputation_major: Cắt cụt trên cổ chân; death: Tử vong; lost: Mất theo dõi. |
| `recurrence_day` | số nguyên | ngày | Ngày ghi nhận: tái phát. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `amputation_minor_day` | số nguyên | ngày | Ngày ghi nhận: cắt cụt dưới cổ chân. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `amputation_major_day` | số nguyên | ngày | Ngày ghi nhận: cắt cụt trên cổ chân. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `death_day` | số nguyên | ngày | Ngày ghi nhận: tử vong. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `lost_day` | số nguyên | ngày | Ngày ghi nhận: mất theo dõi. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |

## plans.csv: Phác đồ

Mỗi dòng một phiên bản phác đồ bác sĩ đã xác nhận.

| Cột | Kiểu | Đơn vị | Nghĩa |
| --- | --- | --- | --- |
| `subject_code` | chữ |  | Mã người bệnh nghiên cứu. Không suy ngược ra mã hồ sơ. |
| `wound_code` | chữ |  | Mã vết. Duy nhất trong một người bệnh. |
| `plan_version` | số nguyên |  | Phiên bản phác đồ. |
| `effective_day` | số nguyên | ngày | Ngày áp dụng. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `end_day` | số nguyên | ngày | Ngày kết thúc dự kiến. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `status` | chữ |  | Trạng thái phác đồ. `draft` Nháp; `scheduled` Chờ áp dụng; `active` Đang áp dụng; `paused` Tạm dừng; `expired` Hết hạn; `ended` Kết thúc. |
| `energy_level` | số |  | Mức năng lượng. Mức đặt trên máy. Không cùng thang liều giữa ba chế độ. |
| `treatment_mode` | chữ |  | Chế độ điều trị. `cold` Cold; `hybrid` Hybrid; `thermal` Thermal. |
| `duration_sec` | số nguyên | giây | Thời gian chiếu mỗi phiên. Bác sĩ kê, không phải liều tối ưu. |
| `sessions_per_visit` | số nguyên |  | Số phiên mỗi ngày điều trị. |
| `phases` | chữ |  | Các giai đoạn. ngày đầu:ngày cuối:kiểu lịch:n, nối bằng dấu \|. Kiểu lịch: daily, every_n_days, n_per_week. |
| `area_cm2` | số | cm² | Diện tích dùng để tính. Diện tích xác nhận gần nhất không muộn hơn ngày của dòng. Có thể là ước tính theo tem. Từ 0. |
| `area_day` | số nguyên | ngày | Ngày có diện tích dùng để tính. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `area_image_id` | chữ |  | Ảnh có diện tích dùng để tính. Trống khi ảnh đó không có trong gói. |
| `seconds_per_cm2` | số | giây/cm² | Thời gian chiếu trên diện tích. duration_sec chia area_cm2. |
| `goal` | chữ |  | Mục tiêu điều trị. `bacterial` Giảm vi khuẩn; `healing` Kích thích liền; `both` Cả hai. |
| `bed_prep` | chữ |  | Nền vết trước khi chiếu. `cleaned` Đã làm sạch; `debrided` Đã cắt lọc; `not_cleaned` Chưa làm sạch. |
| `moisture` | chữ |  | Độ ẩm bề mặt. `dry` Khô; `moist` Ẩm; `wet` Ướt, đọng dịch. `unable`: không đánh giá được. |
| `limb_pulse` | chữ |  | Mạch ở chi có vết. `present` Bắt được; `weak` Yếu; `absent` Không có. `unable`: không đánh giá được. |
| `sensation` | chữ |  | Cảm giác quanh vết. `intact` Còn; `reduced` Giảm; `lost` Mất. `unable`: không đánh giá được. |
| `caution` | chữ |  | Điều cần thận trọng. Nhiều lựa chọn nối bằng dấu \|. none: Không có; tumor: U tại vết; pregnancy: Mang thai; near_eye: Gần mắt. |

## sessions.csv: Phiên điều trị

Mỗi dòng một phiên. Khóa: `subject_code`, `wound_code`, `session_order`.

| Cột | Kiểu | Đơn vị | Nghĩa |
| --- | --- | --- | --- |
| `subject_code` | chữ |  | Mã người bệnh nghiên cứu. Không suy ngược ra mã hồ sơ. |
| `wound_code` | chữ |  | Mã vết. Duy nhất trong một người bệnh. |
| `session_order` | số nguyên |  | Thứ tự phiên của vết. |
| `session_day` | số nguyên | ngày | Ngày điều trị. Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó. |
| `source` | chữ |  | Nguồn ghi phiên. `device` Máy điều trị báo; `manual` Nhập tay; `simulated` Máy giả lập, không dùng để huấn luyện. |
| `device_status` | chữ |  | Trạng thái máy báo. `completed` Hoàn tất; `interrupted` Gián đoạn; `over_limit` Vượt giới hạn; `unknown` Chưa đủ dữ liệu. |
| `plan_version` | số nguyên |  | Phiên bản phác đồ. |
| `energy_level` | số |  | Mức năng lượng. Mức đặt trên máy. Không cùng thang liều giữa ba chế độ. |
| `treatment_mode` | chữ |  | Chế độ điều trị. `cold` Cold; `hybrid` Hybrid; `thermal` Thermal. |
| `duration_sec` | số nguyên | giây | Thời gian chiếu máy báo. |
| `area_cm2` | số | cm² | Diện tích dùng để tính. Diện tích xác nhận gần nhất không muộn hơn ngày của dòng. Có thể là ước tính theo tem. Từ 0. |
| `seconds_per_cm2` | số | giây/cm² | Thời gian chiếu trên diện tích. duration_sec chia area_cm2. |
| `pain_max` | số nguyên | điểm | Đau nhất khi chiếu. Từ 0 đến 10. `unable`: không đánh giá được. |
| `feeling` | chữ |  | Cảm giác khi chiếu. Nhiều lựa chọn nối bằng dấu \|. normal: Bình thường; stinging: Châm chích; burning: Nóng rát. `unable`: không đánh giá được. |
| `ending` | chữ |  | Phiên kết thúc thế nào. `full` Đủ thời gian; `early` Dừng sớm. |
| `spacer` | chữ |  | Đầu phát. `spacer` Có vòng đệm; `contact` Chạm trực tiếp. `unable`: không đánh giá được. |
| `skin_24h` | chữ |  | Da 24 giờ sau phiên trước. Nhiều lựa chọn nối bằng dấu \|. normal: Bình thường; redness: Đỏ; swelling: Sưng; blister: Phồng rộp; more_pain: Đau tăng. `unable`: không đánh giá được. |
| `patient_pain_before` | số nguyên | điểm | Bệnh nhân tự báo: đau trước phiên. Từ 0 đến 10. |
| `patient_pain_after` | số nguyên | điểm | Bệnh nhân tự báo: đau sau phiên. Từ 0 đến 10. |
| `patient_burning` | số nguyên |  | Bệnh nhân tự báo: nóng rát. `0` Không; `1` Có. |
| `patient_stinging` | số nguyên |  | Bệnh nhân tự báo: châm chích. `0` Không; `1` Có. |
| `patient_redness_next_day` | số nguyên |  | Bệnh nhân tự báo: đỏ da hôm sau. `0` Không; `1` Có. |
| `patient_swelling_next_day` | số nguyên |  | Bệnh nhân tự báo: sưng hôm sau. `0` Không; `1` Có. |

## reports.csv: Báo cáo của người bệnh

Mỗi dòng một báo cáo triệu chứng hoặc sự cố máy do người bệnh gửi. Nội dung chữ không xuất. Khóa: `subject_code`, `report_order`.

| Cột | Kiểu | Đơn vị | Nghĩa |
| --- | --- | --- | --- |
| `subject_code` | chữ |  | Mã người bệnh nghiên cứu. Không suy ngược ra mã hồ sơ. |
| `wound_code` | chữ |  | Mã vết. Trống khi báo cáo không gắn vết nào có trong gói. |
| `report_order` | số nguyên |  | Thứ tự báo cáo của người bệnh. |
| `report_day` | số nguyên | ngày | Ngày gửi báo cáo. Số ngày so với ngày bắt đầu theo dõi vết. wound_code trống thì tính theo vết bắt đầu sớm nhất của người bệnh trong gói. |
| `report_kind` | chữ |  | Loại báo cáo. `symptom` Triệu chứng; `device` Sự cố máy; `wrong_wound` Bệnh nhân báo phác đồ sai vết. |
| `pain_level` | số nguyên | điểm | Mức đau bệnh nhân tự báo. Từ 0 đến 10. |
| `handled` | số nguyên |  | Bác sĩ đã đánh dấu xử lý. `0` Không; `1` Có. |

## labels.json: các trường ngoài labels.csv

| Cột | Kiểu | Đơn vị | Nghĩa |
| --- | --- | --- | --- |
| `seq` | số nguyên |  | Số thứ tự ảnh trong bộ dữ liệu. Chỉ có ở gói máy chủ. Giữ nguyên giữa các lần xuất. |
| `filenames` | đối tượng |  | Ba tên logic của ảnh. original, area, assessment. Chỉ có ở gói xuất từ ứng dụng. |
| `assessment_codes` | đối tượng |  | Kết quả phiếu đánh giá. version, catalog_version, results: [{code, status, value, source}]. Mã giải nghĩa ở assessment-codes.json. |
| `image_type_label` | chữ |  | Tên loại ảnh. |
| `image_width` | số nguyên | điểm ảnh | Chiều rộng ảnh. |
| `image_height` | số nguyên | điểm ảnh | Chiều cao ảnh. |
| `outline` | mảng |  | Viền vết bác sĩ chốt. Các điểm [x, y]. |
| `outline_source` | chữ |  | Nguồn viền. `ai` AI, giữ nguyên; `ai_edited` AI, bác sĩ đã chỉnh; `seeded` Bác sĩ chỉnh từ viền mặc định; `manual` Bác sĩ khoanh. |
| `tissue_state` | chữ |  | Trạng thái vùng mô. `none` Chưa gán; `draft` Chưa xác nhận; `confirmed` Đã xác nhận. |
| `tissue_label_version` | số nguyên |  | Phiên bản vùng mô. |
| `tissue_confirmed_version` | số nguyên |  | Phiên bản vùng mô đã xác nhận. |
| `tissue_regions` | mảng |  | Vùng mô. [{region_id, tissue_code, polygon, holes, source, edited, mixed_tissue}]. Trống khi chưa xác nhận. Vẽ theo thứ tự, vùng sau đè vùng trước. |
| `traits` | đối tượng |  | Năm tính chất. Cùng mã với năm cột trong labels.csv. |
| `area_reference_cm2` | số | cm² | Diện tích tham chiếu. Bác sĩ đo và xác nhận. Trống khi chỉ có ước tính theo tem. Từ 0. |
| `area_reference_method` | chữ |  | Cách đo diện tích tham chiếu. `ruler_on_wound` Thước đo trên vết thương; `photo_software` Phần mềm đo trên ảnh; `ar_estimate` Ước lượng AR được bác sĩ nhận; `stamp_estimate` Ước tính theo tem; `other` Cách khác, bác sĩ ghi bằng chữ (không xuất nguyên văn); `not_recorded` Có số đo nhưng không ghi cách đo. |
| `device` | đối tượng |  | Máy chụp. platform, model, os_version. Trống với ảnh từ thư viện. |
| `set_view` | số nguyên |  | Vị trí trong bộ hai mặt. 0 là toàn cảnh, 1 và 2 là hai mặt, 3 và 4 là ảnh nghiêng. |
| `face_area_cm2` | số | cm² | Diện tích một mặt theo tem. Bộ hai mặt. Không phải diện tích toàn vết. |
| `stamp_size_mm` | số nguyên | mm | Cạnh tem. |
| `stamp_corners` | mảng |  | Góc các tem. Mỗi tem bốn điểm [x, y]. |
| `color_calibration` | đối tượng |  | Hiệu chuẩn màu theo tem. Mẫu màu và ma trận ước tính, chưa kiểm chứng. Thứ tự ô A1 đến C3. |
| `stamp_algorithm` | chữ |  | Phiên bản thuật toán đo theo tem. |
| `check_segment` | đối tượng |  | Đoạn đối chiếu. {a, b}, mỗi đầu là [x, y]. |
| `frame_fit` | chữ |  | Phạm vi vết trong khung. `within` Nằm trọn trong khung; `beyond` Vết thương quá lớn; `closed` Vết đã đóng; `skipped` Chỉ ghi nhận ảnh. |
| `measure_lines` | đối tượng |  | Đường đo dài và rộng. length và width, mỗi đường hai điểm [x, y]. |
| `manual_dims_cm` | đối tượng |  | Dài và rộng đo tay. length và width, đơn vị cm. |
| `ai` | đối tượng |  | Dự đoán của AI. detector, box, hull, area_fraction, automatic_area_cm2. Giữ nguyên bản gốc, không phải nhãn. |
| `pwat` | đối tượng |  | Điểm PWAT bác sĩ chấm. version, source, status, total_score, scores, skin_factors. |
| `pwat_ai` | mảng |  | Điểm PWAT AI dự đoán. [{version, model, scores, total_score}]. |
| `timeline` | đối tượng |  | Mốc chụp. days_since_start, capture_order. |
| `session` | đối tượng |  | Phiên trước ảnh. after_session, plan_version. |
| `raters` | đối tượng |  | Người xác nhận. Mã ẩn danh cho label, area, tissue, assessment. Cùng người có cùng mã ở mọi lần xuất. |

## Tiêu chí đánh giá trong assessment_codes

Danh mục V1.2 (phiên bản 5). Danh mục do nhóm phát triển đề xuất, chờ nhóm chuyên môn thống nhất. `status`: `assessed` đã đánh giá, `no_sign` không ghi nhận dấu hiệu, `not_measured` chưa đo, `not_applicable` không áp dụng, `unable` không đánh giá được, `empty` chưa nhập.

| Mã | Tiêu chí | Nhóm | Kiểu | Bắt buộc | Giá trị |
| --- | --- | --- | --- | --- | --- |
| `DT` | Diện tích | Diện tích và hình thái | Liên kết với ảnh | Có | cm² |
| `BO` | Bờ vết | Diện tích và hình thái | Chọn một | Có | `1` Phẳng, liền nền (Bờ ngang mặt nền vết, không có thành); `2` Có thành, nền sâu hơn bờ (Thấy thành vết. Đáy thấp hơn bờ); `3` Cuộn, dày (Mép da cuộn xuống, gờ dày. Sờ mềm đến chắc); `4` Có hốc dưới bờ (đã ngừng dùng); `5` Không thấy ranh giới (Không phân biệt được đường viền vết, ví dụ khi đang lên da); `6` Xơ cứng, sừng hóa (Bờ cứng khi sờ, hoặc dày như chai) |
| `HD` | Hốc dưới bờ | Diện tích và hình thái | Chọn một | Có | `0` Không; `1` Có |
| `HDS` | Độ sâu hốc | Diện tích và hình thái | Số | Có | cm, từ 0 đến 30 |
| `HDH` | Hướng hốc | Diện tích và hình thái | Thang điểm | Có | clock, từ 1 đến 12 |
| `MDS` | Độ sâu nhìn thấy | Diện tích và hình thái | Chọn một | Có | `1` Nông (Mất một phần bề dày da: trầy, phồng rộp hoặc hố nông); `2` Qua hết da (Mất hết bề dày da. Chưa lộ cân, cơ, gân, xương); `3` Lộ cân, cơ, gân, xương (Nhìn thấy hoặc chạm được một trong các mô này); `4` Bị che, không thấy đáy (Hoại tử hoặc giả mạc che đáy vết) |
| `DS` | Độ sâu đo bằng que thăm | Diện tích và hình thái | Số | Có | cm, từ 0 đến 30 |
| `KM` | Khép mép vết mổ | Diện tích và hình thái | Chọn một |  | `1` Khép kín; `2` Hở một phần; `3` Hở hết |
| `LM` | Loại mô thấy được | Thành phần nền vết thương | Chọn nhiều | Có | `1` Mô hạt; `2` Giả mạc; `3` Mô hoại tử; `4` Biểu mô |
| `LHT` | Loại hoại tử, giả mạc | Thành phần nền vết thương | Chọn một |  | `0` Không có (đã ngừng dùng); `1` Mềm, vàng xám (Giả mạc vàng, trắng hoặc xám); `2` Mảng đen, mềm (Mảng đen ẩm, bám chắc vào nền); `3` Mảng đen, cứng (Mảng đen khô như vảy, bám chắc vào nền và bờ) |
| `CLH` | Chất lượng mô hạt | Thành phần nền vết thương | Chọn một |  | `1` Đỏ tươi, hạt đều (Đỏ tươi, bóng, bề mặt hạt đều); `2` Nhạt màu (Hồng nhạt, hoặc đỏ xỉn, sẫm); `3` Dễ chảy máu (Chạm nhẹ là chảy máu); `4` Quá phát (Mô hạt nhô cao, mềm, bóng) |
| `HT` | Tỷ lệ mô hoại tử | Thành phần nền vết thương | Liên kết với ảnh |  | % |
| `MH` | Tỷ lệ mô hạt | Thành phần nền vết thương | Liên kết với ảnh |  | % |
| `BM` | Tỷ lệ biểu mô hóa | Thành phần nền vết thương | Liên kết với ảnh |  | % |
| `GM` | Tỷ lệ giả mạc | Thành phần nền vết thương | Liên kết với ảnh |  | % |
| `LD` | Lượng dịch tiết | Dịch tiết | Chọn một | Có | `0` Không (Nền vết khô); `1` Ít (Nền ẩm, hoặc dịch thấm dưới 25% băng); `2` Vừa (Nền đẫm dịch, dịch thấm 25 đến 75% băng); `3` Nhiều (Nền ngập dịch, dịch thấm trên 75% băng) |
| `TD` | Tính chất dịch tiết | Dịch tiết | Chọn một | Có | `1` Dịch trong (Loãng, trong); `2` Lẫn máu (Loãng, đỏ nhạt đến hồng); `3` Máu (Loãng, đỏ tươi); `4` Lẫn mủ (Dịch loãng, hơi đục, có ít mủ); `5` Mủ (Đục, màu nâu nhạt, vàng hoặc xanh. Có thể hôi) |
| `DQ` | Da quanh vết | Da và mô xung quanh | Chọn nhiều | Có | `0` Da lành; `1` Khô, bong vảy; `2` Chai, dày; `3` Đổi sắc tố (Da sậm hoặc nhạt hơn vùng lành); `4` Viêm, trợt; `5` Cứng, chắc (Da chắc bất thường, không véo lên được); `6` Mềm do ẩm (Da trắng, nhăn vì ngấm dịch); `7` Tím, bầm |
| `DAU` | Mức đau (0 đến 10) | Triệu chứng | Thang điểm | Có | NRS, từ 0 đến 10 |
| `NT` | Dấu hiệu nghi nhiễm trùng | Triệu chứng | Chọn nhiều | Có | `0` Không ghi nhận; `1` Chảy mủ; `2` Đỏ lan rộng quanh vết (đã ngừng dùng); `3` Sốt; `4` Dễ chảy máu (Mô hạt chạm nhẹ là chảy máu); `5` Vết rộng ra; `6` Đỏ da (đã ngừng dùng); `7` Nóng; `8` Sưng; `9` Đau tăng; `10` Mùi hôi; `11` Đỏ lan > 2 cm (Đỏ lan quá 2 cm tính từ bờ vết); `12` Đỏ da ≤ 2 cm (Đỏ không quá 2 cm tính từ bờ vết); `13` Mô hạt quá phát (Mô hạt nhô cao, mềm, bóng); `14` Dịch tăng (Dịch nhiều hơn lần trước); `15` Chậm liền (Liền chậm hơn dự kiến) |
| `TT` | Tiến triển | Diễn biến | Chọn một | Có | `1` Cải thiện; `2` Ổn định; `3` Xấu đi; `4` Chưa đủ dữ liệu; `5` Đã liền |
