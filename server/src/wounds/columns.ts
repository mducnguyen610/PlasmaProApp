/** Các cột của bảng wound trả cho ứng dụng, dùng ở API vết thương và trong hồ sơ. */
export const WOUND_COLUMNS = `id, patient_id AS "patientId", code, location, location_code AS "locationCode",
  to_char(start_date, 'YYYY-MM-DD') AS "startDate", status, version, updated_at AS "updatedAt", revisit_at AS "revisitAt",
  to_char(revisit_date, 'YYYY-MM-DD') AS "revisitDate",
  to_char(closure_check1, 'YYYY-MM-DD') AS "closureCheck1", to_char(follow_up_from, 'YYYY-MM-DD') AS "followUpFrom",
  to_char(onset_date, CASE onset_precision WHEN 'month' THEN 'YYYY-MM' ELSE 'YYYY-MM-DD' END) AS "onsetDate", onset_unknown AS "onsetUnknown",
  ARRAY(SELECT json_build_object('group', c.cause_group, 'subtype', c.subtype, 'confirmation', c.confirmation, 'at', c.recorded_at, 'by', c.recorded_by)
    FROM wound_cause c WHERE c.wound_id = wound.id ORDER BY c.seq) AS causes`;
