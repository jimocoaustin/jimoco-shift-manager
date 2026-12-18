/* Jimoco Shift Standalone */
(function () {
  'use strict';

  var cfg = window.JIMOCO_CONFIG || {};
  var supabase = null;
  var employees = [];
  var _mr = sessionStorage.getItem('jimoco_mgr');
  var managerRole = (_mr === 'manager') ? 'manager' : 'owner'; /* '1'은 구버전 오너 세션 */
  var managerAuthed = (_mr === '1' || _mr === 'owner' || _mr === 'manager');
  var currentShiftEmp = null;
  var editingShiftId = null; /* 기록 화면에서 본인 근무 기록 수정 중이면 그 shift id */
  var mgrToken = sessionStorage.getItem('jimoco_mgr_token') || null; /* 매니저 세션 토큰 (RPC 인증) */
  var allEmployees = []; /* 승인 대기 포함 전체 직원 (관리자 세션에서만 채워짐) */
  var verifiedPin = null; /* PIN 게이트를 통과한 직원 PIN (기록·본인 정보 조회용) */
  var verifiedPinEmpId = null; /* verifiedPin 이 어느 직원 것인지 (근무시간 확인에서 다른 직원 PIN 재사용 방지) */
  var ipCache = null;
  var payrollCache = { shifts: [], closeouts: [], start: '', end: '', computed: null };
  var tipTotalCents = null, tipAppCents = 0; /* null = 서버 팁 합계 기본값 */
  var payrollRoleFilter = 'all';
  var showBonusDetail = true;
  var lang = 'en';

  /* 마감 정산: 권종 정의 (id, DB 컬럼, 센트 가치) */
  var DENOMS = [
    { id: 'coC100', key: 'count_100', cents: 10000 },
    { id: 'coC50',  key: 'count_50',  cents: 5000 },
    { id: 'coC20',  key: 'count_20',  cents: 2000 },
    { id: 'coC10',  key: 'count_10',  cents: 1000 },
    { id: 'coC5',   key: 'count_5',   cents: 500 },
    { id: 'coC2',   key: 'count_2',   cents: 200 },
    { id: 'coC1',   key: 'count_1',   cents: 100 },
    { id: 'coC25',  key: 'count_25c', cents: 25 }
  ];
  var coPrevCounted = 0;
  var coOpeningFromRecord = null;
  var coEditingId = null;
  var coWithdrawCents = 0;   /* 그날 오너 인출 합계 (정산 예상 금액에서 차감) */
  var coWithdrawItems = [];
  var wdCache = [];
  var closeoutCache = { rows: [], month: '' };
  var todayCoCache = { rows: [] };
  var coReturnToToday = false;
  var resCache = []; /* 예약 탭: 현재 불러온 예약 목록 */
  var editingResId = null; /* 예약 수정 중이면 해당 예약 id */
  var resViewMonth = null; /* 예약 월별 보기: 현재 보고 있는 달 (그 달 1일 Date) */
  var resSelDate = null; /* 예약 달력에서 선택한 날짜 (YYYY-MM-DD) */
  var resExpandedId = null; /* 예약 목록에서 상세가 펼쳐진 예약 id */

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 다국어 (KO/EN) ---------- */
  var I18N = {
    ko: {
      appTitle: 'Jimoco 직원 관리',
      lockTitle: 'Jimoco 직원 관리',
      lockDesc: '비밀번호를 입력하세요.',
      lockPh: '비밀번호',
      unlock: '확인',
      confirm: '확인',
      headerTitle: '직원 관리',
      admin: '관리자',
      servers: '서버',
      kitchen: '주방',
      tabPayroll: '급여',
      tabEmployees: '직원 관리',
      tabPin: '비밀번호 관리',
      logout: '로그아웃',
      thisWeek: '이번 주',
      thisMonth: '이번 달',
      lastMonth: '지난달',
      load: '조회',
      exportCsv: 'CSV 내보내기',
      filterAll: '전체',
      shiftRecords: '근무 기록',
      wageSection: '월급',
      tipSection: '팁',
      openEmpModal: '직원 관리 열기',
      empTabDesc: '큰 창에서 직원을 추가·수정합니다.',
      mgrPwTitle: '오너 비밀번호',
      mgrAcctTitle: '관리자 권한 계정',
      mgrUserPh: '새 아이디',
      mgrPwPh: '비밀번호 (8자+, 대문자+특수문자)',
      mgrPwRule: '비밀번호는 8자 이상이며 대문자와 특수문자를 포함해야 합니다.',
      show: '보기',
      hide: '숨기기',
      signup: '회원가입',
      findPw: '비밀번호 찾기',
      suTitle: '관리자 권한 회원가입',
      signupDesc: '가입 신청 후 오너 승인 시 로그인할 수 있습니다.',
      email: '이메일',
      confirmPw: '비밀번호 확인',
      pwRuleGuide: '비밀번호는 8자 이상, 대문자와 특수문자를 포함해야 합니다. (예: Jimoco!2026)',
      signupApply: '가입 신청',
      resetTitle: '비밀번호 찾기',
      sendCode: '코드 받기',
      codeSent: '이메일로 코드를 보냈습니다. (최대 5분 소요)',
      code: '인증 코드',
      changePw: '비밀번호 변경',
      pendingTitle: '승인 대기',
      approve: '승인',
      reject: '거절',
      approved: '승인되었습니다.',
      mgrEmailPh: '이메일',
      mgrPwEditPh: '새 비번 (변경 시만 입력)',
      needEmail: '이메일을 입력해주세요.',
      badEmail: '올바른 이메일 형식이 아닙니다.',
      dupUser: '이미 사용 중인 아이디입니다.',
      signupPending: '가입 신청 완료! 오너 승인 후 로그인할 수 있습니다.',
      noEmail: '등록된 이메일이 없습니다. 오너에게 문의하세요.',
      codeFail: '코드가 올바르지 않거나 만료되었습니다.',
      resetDone: '비밀번호가 변경되었습니다. 로그인해주세요.',
      pendingLogin: '아직 승인 대기 중입니다. 오너에게 문의하세요.',
      newEmpReg: '새 직원 등록',
      empRegTitle: '새 직원 등록',
      empRegDesc: '정보를 입력하면 오너 승인 후 출근 등록이 가능합니다.',
      empNamePh: '이름',
      empPhonePh: '전화번호',
      regPinPh: 'PIN 4~8자리 숫자 (출근용)',
      empRegBtn: '등록 신청',
      empRegDone: '등록 신청 완료! 오너 승인 후 출근할 수 있습니다.',
      needPhone: '전화번호를 입력해주세요.',
      empPendingTitle: '승인 대기 중인 직원',
      empApproveTitle: '승인: ',
      empApprove: '승인하고 저장',
      noPendingEmp: '대기 중인 직원이 없습니다.',
      needUsername: '아이디를 입력하세요.',
      mgrUserExists: '이미 있는 아이디입니다.',
      confirmDelMgr: '이 관리자 권한 계정을 삭제할까요?',
      noManagers: '등록된 관리자 권한 계정이 없습니다.',
      confirmDelCo: '이 마감 정산 기록을 삭제할까요?',
      loginUser: '아이디',
      ownerUser: '아이디',
      staffPinTitle: '직원 PIN',
      curVal: '현재 비밀번호',
      newPw: '새 비밀번호 (4자 이상)',
      newPw2: '새 비밀번호 확인',
      change: '변경',
      add: '추가',
      screenPwTitle: '출근 화면 비밀번호',
      workDate: '근무 날짜',
      clockIn: '출근 시간',
      clockOut: '퇴근 시간',
      tips: '팁 ($)',
      fulltimeCheck: '풀타임 근무 (부스터는 저녁 시간만)',
      fulltimeShort: '풀타임',
      eveningStart: '저녁 쉬프트 시작 시간',
      shiftType: '쉬프트 유형',
      shiftOpen: '오픈',
      shiftClose: '마감',
      shiftCloseTogether: '마감 같이',
      needShiftType: '쉬프트 유형(오픈/마감/마감 같이)을 먼저 선택하세요.',
      noticeAck: '확인했어요',
      bdTitle: '예약 차단 날짜',
      bdDesc: '웹사이트 예약에서 막을 날짜예요. 추가·삭제하면 바로 반영돼요 (배포 불필요).',
      bdYearly: '매년 반복',
      bdEveryYear: '매년',
      bdOnce: '한 번만',
      bdEmpty: '차단된 날짜가 없어요.',
      bdNeedDate: '날짜를 먼저 선택하세요.',
      masterPinTitle: '마스터 PIN (오너 전용)',
      masterPinDesc: '모든 직원의 기록·수정을 열 수 있는 오너 전용 번호입니다.',
      masterPinNew: '새 마스터 PIN (4~8자리 숫자)',
      eveOrder: '저녁 시작 시간은 출근과 퇴근 사이여야 합니다.',
      timePh: '14:00',
      save: '저장',
      cancel: '취소',
      loginTitle: '관리자 로그인',
      password: '비밀번호',
      empModalTitle: '직원 관리',
      empFormNew: '새 직원 추가',
      empFormEdit: '직원 수정: ',
      empName: '직원 이름 *',
      role: '역할',
      roleServer: '서버',
      roleKitchen: '주방',
      hourlyRate: '시급 ($)',
      ratePh: '예: 19.00',
      empPin: '직원 PIN (4~8자리, 출근용)',
      empPinPh: '비워두면 미설정',
      phone: '연락처',
      address: '주소',
      sin: 'SIN 번호',
      birthday: '생일',
      firstShift: '첫 출근일',
      clear: '새로 입력',
      del: '삭제',
      edit: '수정',
      empListTitle: '등록된 직원',
      empListDesc: '직원을 눌러 정보를 크게 열고 수정하세요.',
      empInfoTitle: '직원 정보 목록',
      empInfoDesc: '오너만 볼 수 있는 전체 직원 정보입니다.',
      empCsvBtn: 'CSV로 내보내기',
      calStat: '스탯 홀리데이 1.5배',
      editShiftTitle: '근무 기록 수정',
      wrongPw: '비밀번호가 틀렸습니다.',
      fail3: '3회 실패했습니다. 관리자에게 알림이 전송됩니다.',
      toastEmpFail: '직원 목록을 불러오지 못했습니다.',
      toastPayrollFail: '급여 데이터를 불러오지 못했습니다.',
      toastPickPeriod: '기간을 선택하세요.',
      toastNoCsv: '내보낼 데이터가 없습니다.',
      toastSaved: '저장됐습니다.',
      toastDeleted: '삭제됐습니다.',
      needAll: '날짜, 출근, 퇴근 시간을 모두 입력하세요.',
      badTime: '시간은 24시간 형식(HH:MM)으로 입력하세요. 예: 14:00',
      futureTime: '현재 시각보다 늦은 시간은 입력할 수 없습니다.',
      saveFail: '저장 실패: ',
      needName: '직원 이름은 필수입니다.',
      badPin: '직원 PIN은 4~8자리 숫자입니다.',
      staffEditTitle: '내 정보 수정',
  histBtn: '기록',
  ctabClock: '출퇴근',
  ctabMore: '더보기',
  schedBtn: '시간표',
  schedTitle: '서버 시간표',
  schedToday: '오늘 근무',
  schedOff: '휴무',
  schedLoading: '시간표를 불러오는 중…',
  schedError: '시간표를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.',
  schedRefresh: '새로고침',
  schedUpdated: '업데이트',
  schedNobody: '오늘 근무 예정 없음',
  recordsDesc: '이름을 누르면 PIN 확인 후 기록을 보여드려요.',
  moreDesc: '가끔 쓰는 기능은 여기로 모았어요.',
  chipToday: '오늘 근무',
  chipOff: '대기',
  timeInput: '시간 입력',
  histTitle: '내 근무 기록',
  tabCalendar: '달력',
  calTipsTotal: '팁 합계',
  calServerTips: '서버 팁 합계',
  calKitchenTips: '주방 팁 합계',
  calSemiEmp: '직원별 팁 합계',
  calWageTotal: '임금 합계',
  calDailyPay: '일당',
  calNone: '이 날 기록이 없습니다.', calEmpPick: '직원별 팁 보기', calEmpAll: '전체 직원', calEmpNone: '이 달에 받은 팁이 없습니다.', calEmpDays: '일',
      calEmpKitchenNote: '주방 팁은 그날 근무시간으로 나눈 금액입니다. 팁 체크는 급여 기간 전체 시간으로 나누기 때문에 금액이 다를 수 있습니다.',
  histTotal: '총 근무시간',
  histDays: '일 근무',
  histWageTotal: '임금 합계',
  histNone: '이 기간에 근무 기록이 없습니다.',
      pinForgot: 'PIN을 잊으셨나요?',
      pinSetupTitle: 'PIN 만들기',
      pinSetupNote: '아직 PIN이 없어요. 기록·본인 정보를 보려면 먼저 본인 PIN을 만들어 주세요.',
      sessionExpired: '로그인 세션이 만료됐어요. 다시 로그인해 주세요.',
      loadFail: '불러오지 못했어요.',
      boostMark: '부스터 10%',
      pinResetTitle: 'PIN 찾기',
      pinResetFor: '대상',
      newPin: '새 PIN',
      confirmPin: 'PIN 확인',
      changePin: 'PIN 변경',
      pinWrong: 'PIN이 틀렸습니다.',
      noEmailForPin: '등록된 이메일이 없습니다. 관리자에게 문의하세요.',
      delFail: '삭제 실패: ',
      changeFail: '변경 실패: ',
      pwShort: '새 비밀번호는 4자 이상이어야 합니다.',
      pwMismatch: '새 비밀번호 확인이 일치하지 않습니다.',
      pwChanged: '비밀번호가 변경됐습니다.',
      confirmDelEmp: '이 직원을 삭제할까요? 근무 기록도 함께 삭제됩니다.',
      confirmDelShift: '이 근무 기록을 삭제할까요?',
      dupShift: '이 날짜에 이미 시간이 겹치는 기록이 있어요. 그래도 저장할까요?',
      needInfo: '추가 정보가 필요합니다.',
      none: '없음',
      noShifts: '근무 기록이 없습니다.',
      total: '합계',
      tipPoolTitle: '주방 팁 풀',
      tipPoolTotalTips: '마감 팁 합계 ($)',
      tipPoolAppTips: '배달앱 팁 ($)',
      poolServerTips: '마감 팁 합계 (서버 70% · 주방 30%)',
      poolKitchenFormula: '주방 팁 (30%)',
      poolGrandTotal: '총팁',
      tipPoolNote: '(주방 근무시간 비율로 배분)',
      thEmployee: '직원',
      thRole: '역할',
      thHours: '시간',
      thRate: '시급',
      thWage: '임금',
      thBooster: '부스터',
      thHoliday: '홀리데이',
      thBonus: '보너스',
      bonusHide: '수당 숨기기',
      thTips: '팁',
      thKShare: '주방팁',
      thTotal: '합계',
      csvDateRange: '날짜 범위',
      tipsWord: '팁',
      tabCloseout: '마감 정산',
      tabSales: '매출',
      salesStore: '매장',
      salesDelivery: '배달',
      salesTotal: '합계',
      salesAvg: '일평균 (합계)',
      salesOrders: '건',
      salesNoData: '매출 기록이 없습니다.',
      salesNote: '매장 매출은 마감 정산 기준, 배달 매출은 Otter에서 매일 자동으로 가져옵니다. 날짜를 누르면 채널별 상세가 열립니다.',
      salesCloseouts: '마감',
      salesCash: '현금 매출',
      wdays: ['일', '월', '화', '수', '목', '금', '토'],
      coSection: '마감 정산',
      coTotalSales: '총매출 ($)',
      coCashSales: '현금 매출 ($) (팁 포함)',
      coPurchases: '물품 구매비 ($)',
      coPurchaseNote: '구매 품목 메모',
      coThPurchases: '구매비',
      wdTitle: '돈통 인출',
      wdBtn: '돈통에서 현금 가져가기',
      wdDesc: '사장님이 돈통에서 현금을 가져가면 여기에 기록하세요. 그날 마감 정산의 예상 금액에서 자동으로 빠집니다.',
      wdAmount: '가져갈 금액 ($)',
      wdNote: '메모 (선택)',
      wdPw: '관리자 비밀번호',
      wdPwNeed: '관리자 비밀번호를 입력하세요.',
      wdPwWrong: '관리자 비밀번호가 틀렸습니다.',
      wdAmountNeed: '금액을 입력하세요.',
      wdEmpty: '이 달 인출 내역이 없습니다.',
      wdMonthTotal: '이 달 인출 합계',
      coWithdraw: '오너 인출',
      coThWithdraw: '인출',
      confirmDelWd: '이 인출 기록을 삭제할까요?',
      coOpening: '오늘 시작 캐쉬 ($)',
      coTotalTip: '팁 ($) · Total Tip',
      coServerTip: '서버 팁 (70%)',
      coEmp2: '두 번째 서버 (선택)',
      coNone: '없음',
      coEach: '1인당',
      coTillCount: '돈통 세기',
      coCounted: '실제 돈통 금액',
      coExpected: '예상 금액',
      coPrevNote: '시작 캐쉬',
      coDiff: '차이',
      coMatch: '일치',
      coThDate: '날짜',
      coThTotalSales: '총매출',
      coThCash: '현금매출',
      coThOpening: '시작캐쉬',
      coThTips: '팁',
      coDayTips: '그날 팁 합계',
      payNoteTitle: '다음 급여에 추가되는 시간',
      psAdjAdded: '추가 시간 반영됨: ',
      coThCounted: '실제',
      coThExpected: '예상',
      coThDiff: '차이',
      coSummary: '월간 합계',
      coMismatch: '차이 건수',
      coNoData: '정산 기록이 없습니다.',
      todayCo: '정산 내역',
      todayCoEmpty: '이 날짜에 입력된 정산이 아직 없습니다.',
      setupTitle: '설정이 필요합니다',
      setupBody: 'config.js 파일에 Supabase URL과 anon key를 입력한 뒤 다시 열어주세요.<br>자세한 순서는 README.md를 참고하세요.',
      tabReservations: '예약',
      resNameLbl: '이름',
      resEmailLbl: '이메일',
      resPhoneLbl: '전화',
      resDateLbl: '날짜',
      resTimeLbl: '시간',
      resPartyLbl: '인원',
      resNoteLbl: '비고',
      resAdd: '예약 추가',
      resSaveEdit: '수정 저장',
      resNew: '새 예약',
      resPrintBtn: '인쇄',
      resFormTitle: '새 예약 받기',
      resEmpty: '예약이 없습니다',
      resEdit: '수정',
      resDelete: '삭제',
      resDelConfirm: '이 예약을 삭제할까요?',
      resNeedFields: '이름·날짜·시간·인원을 확인하세요',
      resDupConfirm: '같은 이름·날짜·시간 예약이 이미 있어요. 그래도 하나 더 추가할까요?',
      resToday: '오늘',
      resTodayTitle: '오늘 예약',
      resNoToday: '오늘 예약이 없습니다',
      resPartyUnit: '명',
      resOpen: '예약 열기',
      resTabDesc: '예약 목록을 보고 추가·수정합니다',
      close: '닫기',
      ppBtn: '급여 정보',
      ppTitle: '급여 정보 (명세서용)',
      ppNew: '새로 추가',
      ppEditTitle: '수정: ',
      ppName: '이름 (명세서 표시)',
      ppEmp: '연결된 직원 (시급제는 필수)',
      ppNoEmp: '없음',
      ppAddr: '주소 (줄바꿈 가능)',
      ppSalary: '월급제 금액 ($, 기간당 · 비우면 시급제)',
      ppEiEx: 'EI 면제',
      ppCppEx: 'CPP 면제',
      ppWkCap: '주 24시간 제한 (금·토·일 8시간, 나머지는 보너스)',
      ppActive: '명세서에 포함',
      ppYtdTitle: '연간 누계 (YTD)',
      ppYtdHint: '기준일까지의 올해 누계예요 (회계사 명세서 기준, 달러). 기준일 이후 확정 저장한 기간은 자동으로 더해집니다.',
      ppYtdAsOf: 'YTD 기준일',
      ytd_wage: '임금',
      ytd_bonus: '보너스',
      ytd_vac: '휴가수당',
      ytd_cpp: 'CPP',
      ytd_ei: 'EI',
      ytd_tax: '소득세',
      ytd_net: '실수령',
      ppEmpty: '등록된 급여 정보가 없습니다.',
      ppHourly: '시급제',
      ppSalaried: '월급제',
      ppInactive: '제외',
      ppNeedEmp: '시급제는 연결된 직원을 골라야 합니다.',
      psBtn: '급여명세서',
      psTitle: '급여명세서',
      psChequeDate: '수표 날짜',
      psPrint: '인쇄용 새 탭',
      psFinalize: '확정 저장',
      psConfirm: '이 기간 급여명세서를 확정 저장할까요? 같은 기간에 저장된 명세서는 덮어씁니다.',
      psSaved: '확정 저장했습니다.',
      psNoProfile: '급여 정보 없음',
      psNoProfileDesc: '근무 기록은 있지만 급여 정보가 없어 명세서에서 빠졌어요: ',
      psYtdLate: 'YTD 기준일이 이 기간 시작일 이후라 기준 누계를 빼고 계산했어요: ',
      psNoRows: '이 기간에 만들 명세서가 없습니다.',
      psNeedLoad: '먼저 급여를 조회하세요.',
      psPopup: '새 탭이 차단됐어요. 이 사이트의 팝업을 허용해 주세요.',
      psVac: '휴가수당 4%',
      psGross: '총지급',
      psTax: '소득세',
      psNet: '실수령 (수표)',
      psTipCheque: '팁 수표',
      psSalary: '월급제',
      psHoursUnconfirmed: '근무시간 확인 안 됨/틀림: ',
      hcTitle: '근무시간 확인',
      hcIntro: '이번 급여 기간 근무 기록이에요. 맞는지 확인해 주세요.',
      hcOk: '맞아요',
      hcWrong: '틀린 게 있어요',
      hcLater: '나중에',
      hcNote: '무엇이 틀렸나요? (짧게)',
      hcSend: '보내기',
      hcThanks: '확인 고마워요!',
      hcWrongSaved: '전달했어요. 내 기록에서 해당 근무를 직접 고치거나 매니저에게 말해 주세요.',
      hcNone: '근무시간 확인 전',
      hcOkLabel: '근무시간 확인 완료',
      hcWrongLabel: '틀린 게 있다고 함'
    },
    en: {
      appTitle: 'Jimoco Staff Manager',
      lockTitle: 'Jimoco Staff Manager',
      lockDesc: 'Enter your password.',
      lockPh: 'Password',
      unlock: 'Unlock',
      confirm: 'OK',
      headerTitle: 'Staff Manager',
      admin: 'Admin',
      servers: 'Servers',
      kitchen: 'Kitchen',
      tabPayroll: 'Payroll',
      tabEmployees: 'Employees',
      tabPin: 'Passwords',
      logout: 'Log out',
      thisWeek: 'This week',
      thisMonth: 'This month',
      lastMonth: 'Last month',
      load: 'Load',
      exportCsv: 'Export CSV',
      filterAll: 'All',
      shiftRecords: 'Shift records',
      wageSection: 'Wages',
      tipSection: 'Tips',
      openEmpModal: 'Open employee management',
      empTabDesc: 'Add or edit employees in the large window.',
      mgrPwTitle: 'Owner password',
      mgrAcctTitle: 'Admin accounts',
      mgrUserPh: 'New username',
      mgrPwPh: 'Password (8+, uppercase + symbol)',
      mgrPwRule: 'Password must be at least 8 characters and include an uppercase letter and a special character.',
      show: 'Show',
      hide: 'Hide',
      signup: 'Sign up',
      findPw: 'Forgot password',
      suTitle: 'Admin sign-up',
      signupDesc: 'You can log in after the owner approves your request.',
      email: 'Email',
      confirmPw: 'Confirm password',
      pwRuleGuide: 'Password must be 8+ characters with an uppercase letter and a special character. (e.g. Jimoco!2026)',
      signupApply: 'Request sign-up',
      resetTitle: 'Forgot password',
      sendCode: 'Send code',
      codeSent: 'A code was sent to your email. (up to 5 minutes)',
      code: 'Verification code',
      changePw: 'Change password',
      pendingTitle: 'Pending approval',
      approve: 'Approve',
      reject: 'Reject',
      approved: 'Approved.',
      mgrEmailPh: 'Email',
      mgrPwEditPh: 'New password (only to change)',
      needEmail: 'Enter your email.',
      badEmail: 'Enter a valid email address.',
      dupUser: 'Username already in use.',
      signupPending: 'Sign-up requested! You can log in after the owner approves.',
      noEmail: 'No registered email. Ask the owner.',
      codeFail: 'Code is invalid or expired.',
      resetDone: 'Password changed. Please log in.',
      pendingLogin: 'Still pending approval. Ask the owner.',
      newEmpReg: 'New employee sign-up',
      empRegTitle: 'New employee sign-up',
      empRegDesc: 'After the owner approves, you can clock in.',
      empNamePh: 'Name',
      empPhonePh: 'Phone number',
      regPinPh: 'PIN 4-8 digits (for clock-in)',
      empRegBtn: 'Request registration',
      empRegDone: 'Registration requested! You can clock in after the owner approves.',
      needPhone: 'Enter your phone number.',
      empPendingTitle: 'Employees pending approval',
      empApproveTitle: 'Approve: ',
      empApprove: 'Approve & save',
      noPendingEmp: 'No employees pending approval.',
      needUsername: 'Enter a username.',
      mgrUserExists: 'Username already exists.',
      confirmDelMgr: 'Delete this admin account?',
      noManagers: 'No admin accounts yet.',
      confirmDelCo: 'Delete this closeout record?',
      loginUser: 'Username',
      ownerUser: 'Username',
      staffPinTitle: 'Staff PINs',
      curVal: 'Current password',
      newPw: 'New password (4+ characters)',
      newPw2: 'Confirm new password',
      change: 'Change',
      add: 'Add',
      screenPwTitle: 'Clock-in screen password',
      workDate: 'Work date',
      clockIn: 'Clock in',
      clockOut: 'Clock out',
      tips: 'Tips ($)',
      fulltimeCheck: 'Full-time shift (booster on evening hours only)',
      fulltimeShort: 'Full-time',
      eveningStart: 'Evening shift start',
      shiftType: 'Shift type',
      shiftOpen: 'Open',
      shiftClose: 'Close',
      shiftCloseTogether: 'Close together',
      needShiftType: 'Pick a shift type first (Open / Close / Close together).',
      noticeAck: 'Got it',
      bdTitle: 'Blocked reservation dates',
      bdDesc: 'Dates the website reservation form will not accept. Changes apply right away — no redeploy.',
      bdYearly: 'Repeat every year',
      bdEveryYear: 'Every year',
      bdOnce: 'Once',
      bdEmpty: 'No blocked dates.',
      bdNeedDate: 'Pick a date first.',
      masterPinTitle: 'Master PIN (owner only)',
      masterPinDesc: 'Owner-only number that opens any employee\'s records and profile.',
      masterPinNew: 'New master PIN (4-8 digits)',
      eveOrder: 'Evening start must be between clock-in and clock-out.',
      timePh: '14:00',
      save: 'Save',
      cancel: 'Cancel',
      loginTitle: 'Admin login',
      password: 'Password',
      empModalTitle: 'Employee management',
      empFormNew: 'Add new employee',
      empFormEdit: 'Edit employee: ',
      empName: 'Employee name *',
      role: 'Role',
      roleServer: 'Server',
      roleKitchen: 'Kitchen',
      hourlyRate: 'Hourly rate ($)',
      ratePh: 'e.g. 19.00',
      empPin: 'Employee PIN (4–8 digits, for clock-in)',
      empPinPh: 'Leave blank for none',
      phone: 'Phone',
      address: 'Address',
      sin: 'SIN',
      birthday: 'Birthday',
      firstShift: 'First shift date',
      clear: 'Clear',
      del: 'Delete',
      edit: 'Edit',
      empListTitle: 'Registered employees',
      empListDesc: 'Tap an employee to open and edit their details.',
      empInfoTitle: 'Employee info list',
      empInfoDesc: 'Full employee details, visible to the owner only.',
      empCsvBtn: 'Export CSV',
      calStat: 'Stat holiday ×1.5',
      editShiftTitle: 'Edit shift record',
      wrongPw: 'Incorrect password.',
      fail3: '3 failed attempts. An alert has been sent to the manager.',
      toastEmpFail: 'Failed to load employees.',
      toastPayrollFail: 'Failed to load payroll data.',
      toastPickPeriod: 'Select a period.',
      toastNoCsv: 'No data to export.',
      toastSaved: 'Saved.',
      toastDeleted: 'Deleted.',
      needAll: 'Enter the date, clock-in, and clock-out times.',
      badTime: 'Enter time in 24-hour format (HH:MM). e.g. 14:00',
      futureTime: 'Time cannot be later than now.',
      saveFail: 'Save failed: ',
      needName: 'Employee name is required.',
      badPin: 'Employee PIN must be 4–8 digits.',
      staffEditTitle: 'Edit my info',
  histBtn: 'History',
  ctabClock: 'Clock',
  ctabMore: 'More',
  schedBtn: 'Schedule',
  schedTitle: 'Server Schedule',
  schedToday: 'Working today',
  schedOff: 'Off',
  schedLoading: 'Loading schedule…',
  schedError: "Couldn't load the schedule. Please try again in a moment.",
  schedRefresh: 'Refresh',
  schedUpdated: 'Updated',
  schedNobody: 'No one scheduled today',
  recordsDesc: 'Tap your name \u2014 enter your PIN to see your records.',
  moreDesc: 'Less-used features live here.',
  chipToday: 'Today',
  chipOff: 'Off',
  timeInput: 'Enter time',
  histTitle: 'My work history',
  tabCalendar: 'Calendar',
  calTipsTotal: 'Total tips',
  calServerTips: 'Server tips',
  calKitchenTips: 'Kitchen tips',
  calSemiEmp: 'Tips by employee',
  calWageTotal: 'Total wages',
  calDailyPay: 'Pay',
  calNone: 'No records for this day.', calEmpPick: 'Tips by employee', calEmpAll: 'Everyone', calEmpNone: 'No tips this month.', calEmpDays: ' days',
      calEmpKitchenNote: 'Kitchen tips here are split by each day\u2019s hours. The tip cheque splits the whole pay period by total hours, so the two can differ.',
  histTotal: 'Total hours',
  histDays: 'days worked',
  histWageTotal: 'Total pay',
  histNone: 'No shifts in this period.',
      pinForgot: 'Forgot your PIN?',
      pinSetupTitle: 'Create your PIN',
      pinSetupNote: 'No PIN set yet. Create your own PIN first to view your records and info.',
      sessionExpired: 'Your login session expired. Please log in again.',
      loadFail: 'Failed to load.',
      boostMark: 'Booster 10%',
      pinResetTitle: 'Find PIN',
      pinResetFor: 'For',
      newPin: 'New PIN',
      confirmPin: 'Confirm PIN',
      changePin: 'Change PIN',
      pinWrong: 'Wrong PIN.',
      noEmailForPin: 'No registered email. Please ask your manager.',
      delFail: 'Delete failed: ',
      changeFail: 'Change failed: ',
      pwShort: 'New password must be at least 4 characters.',
      pwMismatch: 'New passwords do not match.',
      pwChanged: 'Password changed.',
      confirmDelEmp: 'Delete this employee? Their shift records will also be deleted.',
      confirmDelShift: 'Delete this shift record?',
      dupShift: 'You already have a shift that overlaps this time on this date. Save anyway?',
      needInfo: 'More info needed.',
      none: 'None',
      noShifts: 'No shift records.',
      total: 'Total',
      tipPoolTitle: 'Kitchen tip pool',
      tipPoolTotalTips: 'Closeout tips total ($)',
      tipPoolAppTips: 'Delivery app tips ($)',
      poolServerTips: 'Closeout tips total (servers 70% · kitchen 30%)',
      poolKitchenFormula: 'Kitchen tips (30%)',
      poolGrandTotal: 'Total tips',
      tipPoolNote: '(distributed by kitchen hours worked)',
      thEmployee: 'Employee',
      thRole: 'Role',
      thHours: 'Hours',
      thRate: 'Hourly rate',
      thWage: 'Wages',
      thBooster: 'Booster',
      thHoliday: 'Holiday',
      thBonus: 'Bonus',
      bonusHide: 'Hide allowances',
      thTips: 'Tips',
      thKShare: 'Kitchen tips',
      thTotal: 'Total',
      csvDateRange: 'Date range',
      tipsWord: 'Tips',
      tabCloseout: 'Close-out',
      tabSales: 'Sales',
      salesStore: 'In-store',
      salesDelivery: 'Delivery',
      salesTotal: 'Total',
      salesAvg: 'Daily average (total)',
      salesOrders: 'orders',
      salesNoData: 'No sales records.',
      salesNote: 'In-store sales come from register close-outs; delivery sales sync from Otter daily. Tap a date for the channel breakdown.',
      salesCloseouts: 'close-outs',
      salesCash: 'Cash sales',
      wdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      coSection: 'Register close-out',
      coTotalSales: 'Total sales ($)',
      coCashSales: 'Cash sales ($) (incl. tips)',
      coPurchases: 'Supply purchases ($)',
      coPurchaseNote: 'Purchase note',
      coThPurchases: 'Purchases',
      wdTitle: 'Till withdrawals',
      wdBtn: 'Take cash from till',
      wdDesc: 'Record cash the owner takes from the till here. It is deducted automatically from that day\'s expected close-out amount.',
      wdAmount: 'Amount to take ($)',
      wdNote: 'Note (optional)',
      wdPw: 'Admin password',
      wdPwNeed: 'Enter the admin password.',
      wdPwWrong: 'Wrong admin password.',
      wdAmountNeed: 'Enter an amount.',
      wdEmpty: 'No withdrawals this month.',
      wdMonthTotal: 'Withdrawals this month',
      coWithdraw: 'Owner withdrawal',
      coThWithdraw: 'Withdrawal',
      confirmDelWd: 'Delete this withdrawal record?',
      coOpening: 'Opening cash today ($)',
      coTotalTip: 'Tip ($) · Total Tip',
      coServerTip: 'Server tip (70%)',
      coEmp2: 'Second server (optional)',
      coNone: 'None',
      coEach: 'each',
      coTillCount: 'Till count',
      coCounted: 'Counted till',
      coExpected: 'Expected',
      coPrevNote: 'Opening cash',
      coDiff: 'Difference',
      coMatch: 'Match',
      coThDate: 'Date',
      coThTotalSales: 'Total sales',
      coThCash: 'Cash sales',
      coThOpening: 'Opening',
      coThTips: 'Tips',
      coDayTips: 'Tip total for the day',
      payNoteTitle: 'Extra hours on your next paycheck',
      psAdjAdded: 'Extra hours added: ',
      coThCounted: 'Counted',
      coThExpected: 'Expected',
      coThDiff: 'Diff',
      coSummary: 'Monthly totals',
      coMismatch: 'Mismatches',
      coNoData: 'No close-out records.',
      todayCo: 'Close-out records',
      todayCoEmpty: 'No close-out entered for this date yet.',
      setupTitle: 'Setup required',
      setupBody: 'Enter your Supabase URL and anon key in config.js, then reload.<br>See README.md for the steps.',
      tabReservations: 'Reservations',
      resNameLbl: 'Name',
      resEmailLbl: 'Email',
      resPhoneLbl: 'Phone',
      resDateLbl: 'Date',
      resTimeLbl: 'Time',
      resPartyLbl: 'Party size',
      resNoteLbl: 'Note',
      resAdd: 'Add reservation',
      resSaveEdit: 'Save changes',
      resNew: 'New reservation',
      resPrintBtn: 'Print',
      resFormTitle: 'New reservation',
      resEmpty: 'No reservations.',
      resEdit: 'Edit',
      resDelete: 'Delete',
      resDelConfirm: 'Delete this reservation?',
      resNeedFields: 'Please check name, date, time and party size.',
      resDupConfirm: 'A reservation with the same name, date and time already exists. Add another one anyway?',
      resToday: 'Today',
      resTodayTitle: "Today's reservations",
      resNoToday: 'No reservations today.',
      resPartyUnit: ' guests',
      resOpen: 'Open reservations',
      resTabDesc: 'View, add and edit reservations',
      close: 'Close',
      ppBtn: 'Payroll info',
      ppTitle: 'Payroll info (for pay stubs)',
      ppNew: 'Add new',
      ppEditTitle: 'Edit: ',
      ppName: 'Name (on stub)',
      ppEmp: 'Linked employee (required for hourly)',
      ppNoEmp: 'None',
      ppAddr: 'Address (multi-line)',
      ppSalary: 'Salary per pay period ($, blank = hourly)',
      ppEiEx: 'EI exempt',
      ppCppEx: 'CPP exempt',
      ppWkCap: '24h/week cap (Fri–Sun 8h each, rest as bonus)',
      ppActive: 'Include in pay stubs',
      ppYtdTitle: 'Year-to-date (YTD)',
      ppYtdHint: 'Totals for this year up to the as-of date (from the accountant\'s stub, in dollars). Periods finalized after that date are added automatically.',
      ppYtdAsOf: 'YTD as of',
      ytd_wage: 'Wage',
      ytd_bonus: 'Bonus',
      ytd_vac: 'Vacation pay',
      ytd_cpp: 'CPP',
      ytd_ei: 'EI',
      ytd_tax: 'Income tax',
      ytd_net: 'Net pay',
      ppEmpty: 'No payroll info yet.',
      ppHourly: 'Hourly',
      ppSalaried: 'Salaried',
      ppInactive: 'excluded',
      ppNeedEmp: 'Hourly profiles need a linked employee.',
      psBtn: 'Pay stubs',
      psTitle: 'Pay stubs',
      psChequeDate: 'Cheque date',
      psPrint: 'Open print view',
      psFinalize: 'Finalize',
      psConfirm: 'Finalize the pay stubs for this period? Stubs already saved for the same period will be replaced.',
      psSaved: 'Finalized.',
      psNoProfile: 'No payroll info',
      psNoProfileDesc: 'Worked hours but no payroll info, so left out: ',
      psYtdLate: 'YTD as-of date is after this period started, so the base YTD was left out for: ',
      psNoRows: 'No pay stubs for this period.',
      psNeedLoad: 'Load payroll first.',
      psPopup: 'The new tab was blocked. Please allow pop-ups for this site.',
      psVac: 'Vac 4%',
      psGross: 'Gross',
      psTax: 'Tax',
      psNet: 'Net (cheque)',
      psTipCheque: 'Tip cheque',
      psSalary: 'Salary',
      psHoursUnconfirmed: 'Hours not confirmed / reported wrong: ',
      hcTitle: 'Confirm your hours',
      hcIntro: 'These are your shifts for this pay period. Please check they are right.',
      hcOk: 'Correct',
      hcWrong: 'Something\'s wrong',
      hcLater: 'Later',
      hcNote: 'What is wrong? (short)',
      hcSend: 'Send',
      hcThanks: 'Thanks for confirming!',
      hcWrongSaved: 'Sent. Please fix the shift in My records, or tell the manager.',
      hcNone: 'Hours not confirmed yet',
      hcOkLabel: 'Hours confirmed',
      hcWrongLabel: 'Reported something wrong'
    }
  };

  function t(key) {
    var d = I18N[lang] || I18N.ko;
    return d[key] != null ? d[key] : (I18N.ko[key] || key);
  }

  function setLang(l) {
    lang = (l === 'en') ? 'en' : 'ko';
    try { localStorage.setItem('jimoco_lang', lang); } catch (e) {}
    applyI18n();
  }

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
    });
    document.documentElement.lang = lang;
    document.title = t('appTitle');
    var lt = $('langToggle');
    if (lt) lt.textContent = (lang === 'ko') ? 'EN' : '한국어';
    renderClock();
    if (payrollCache.computed) renderPayroll();
    if (closeoutCache.month) renderCloseouts();
    if (resViewMonth) renderReservations();
    if (!$('empModal').classList.contains('hidden')) renderEmpList();
  }

  function countLabel(n) {
    return lang === 'ko' ? '(' + n + '명)' : '(' + n + ')';
  }

  function roleName(role) {
    return role === 'server' ? t('roleServer') : t('roleKitchen');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function toast(msg) {
    var tEl = $('toast');
    tEl.textContent = msg;
    tEl.classList.remove('hidden');
    setTimeout(function () { tEl.classList.add('hidden'); }, 2500);
  }

  function openModal(id) { $(id).classList.remove('hidden'); }
  function closeModal(id) { $(id).classList.add('hidden'); }

  /* 메시지 줄 표시 (ok=true면 초록). el은 요소 또는 id */
  function setMsg(el, text, ok) {
    if (typeof el === 'string') el = $(el);
    el.className = ok ? 'msg ok' : 'msg';
    el.textContent = text || '';
    return el;
  }

  /* ---------- 날짜/시간 (밴쿠버 기준, 24시간제) ----------
     BC주는 2026-03-08부터 서머타임 연중 고정 (Pacific Time, UTC-7).
     기기·브라우저의 시간대 DB가 옛 규칙(11월 첫 일요일 PST 복귀)을 갖고 있으면
     Intl 계산이 실제보다 1시간 어긋나 "미래 시간" 에러가 나므로,
     오프셋을 UTC-7로 고정해 계산한다 (앱 데이터는 전부 2026-03-08 이후). */
  var VAN_OFFSET_MS = -7 * 3600 * 1000;
  function vanShift(d) { return new Date(d.getTime() + VAN_OFFSET_MS); } /* UTC 게터로 밴쿠버 벽시계를 읽는 용도 */
  function pad2(n) { return String(n).padStart(2, '0'); }

  function todayStr() {
    var v = vanShift(new Date());
    return v.getUTCFullYear() + '-' + pad2(v.getUTCMonth() + 1) + '-' + pad2(v.getUTCDate());
  }

  function vancouverNow() {
    var v = vanShift(new Date());
    return new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate(),
      v.getUTCHours(), v.getUTCMinutes(), v.getUTCSeconds());
  }

  /* 로컬 Date의 연·월·일 → 'YYYY-MM-DD' (vancouverNow()·new Date(y, m, d)와 함께 사용) */
  function fmtYMD(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /* 월 라벨: ko "2026년 11월" / en "November 2026" (m은 0부터) */
  var EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  function monthLabel(y, m) {
    return lang === 'ko' ? y + '년 ' + (m + 1) + '월' : EN_MONTHS[m] + ' ' + y;
  }

  // "2026-10-16" + "09:00" -> 밴쿠버 현지시간 기준 epoch ms
  function toMs(dateStr, timeStr) {
    var dp = dateStr.split('-').map(Number);
    var tp = timeStr.split(':').map(Number);
    return Date.UTC(dp[0], dp[1] - 1, dp[2], tp[0], tp[1] || 0) - VAN_OFFSET_MS;
  }

  // 24시간제 검증 + 정규화 ("9:00" -> "09:00", "1400" -> "14:00"), 실패 시 null
  function normTime24(str) {
    var s = (str || '').trim().replace(/\s/g, '');
    if (/^\d{3,4}$/.test(s)) {
      s = s.length === 3 ? '0' + s : s;
      s = s.slice(0, 2) + ':' + s.slice(2);
    }
    var m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(s);
    if (!m) return null;
    return m[1].padStart(2, '0') + ':' + m[2];
  }

  function fmtTime(iso) {
    var v = vanShift(new Date(iso));
    return pad2(v.getUTCHours()) + ':' + pad2(v.getUTCMinutes());
  }

  function dollars(cents) {
    return (Math.round(cents) / 100).toFixed(2);
  }

  function parseCents(str) {
    var v = parseFloat(str);
    return (isNaN(v) || v < 0) ? 0 : Math.round(v * 100);
  }

  /* ---------- 현재 시각 표시 (America/Vancouver, 24시간제) ---------- */
  function tickClock() {
    try {
      var v = vanShift(new Date());
      var y = v.getUTCFullYear(), mo = pad2(v.getUTCMonth() + 1), da = pad2(v.getUTCDate());
      var wd = t('wdays')[v.getUTCDay()];
      var dateStr = (lang === 'ko')
        ? y + '. ' + mo + '. ' + da + '. (' + wd + ')'
        : mo + '/' + da + '/' + y + ' ' + wd;
      var timeStr = pad2(v.getUTCHours()) + ':' + pad2(v.getUTCMinutes()) + ':' + pad2(v.getUTCSeconds());
      var cd = $('clockDate'), ct = $('clockTime');
      if (cd) cd.textContent = dateStr;
      if (ct) ct.textContent = timeStr;
    } catch (e) { /* 표시 생략 */ }
  }

  function startClock() {
    tickClock();
    setInterval(tickClock, 1000);
  }

  function nowHM() {
    var v = vanShift(new Date());
    return pad2(v.getUTCHours()) + ':' + pad2(v.getUTCMinutes());
  }

  /* ---------- 초기화 ---------- */
  /* ---------- RPC 헬퍼 (보안: 개인정보·비밀번호는 RPC로만 접근) ---------- */
  async function rpc(name, args) {
    var res = await supabase.rpc(name, args || {});
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }
  /* 매니저 세션이 필요한 RPC: 토큰 만료 시 null이 돌아오면 알리고 중단 */
  async function mgrRpc(name, args) {
    var a = args || {};
    a.p_token = mgrToken;
    var data = await rpc(name, a);
    if (data === null || data === false) { toast(t('sessionExpired')); throw new Error('session'); }
    return data;
  }
  /* 오류를 던지지 않는 버전: 실패(세션 만료 포함)면 null */
  async function rpcSafe(name, args) {
    try { return await rpc(name, args); } catch (e) { return null; }
  }
  async function mgrRpcSafe(name, args) {
    try { return await mgrRpc(name, args); } catch (e) { return null; }
  }
  /* 로그인 세션이 있으면 개인정보 포함 전체 직원 목록으로 교체 */
  async function refreshFullEmployees() {
    if (!mgrToken) return;
    try {
      var rows = await rpc('admin_employees', { p_token: mgrToken });
      if (!rows) return;
      allEmployees = rows;
      employees = rows.filter(function (e) { return e.active && !e.pending; });
    } catch (e) {}
  }
  async function reloadEmployees() {
    if (mgrToken) { await refreshFullEmployees(); }
    else { await loadEmployees(); }
  }

  async function init() {
    try { lang = localStorage.getItem('jimoco_lang') === 'ko' ? 'ko' : 'en'; } catch (e) { lang = 'en'; }
    bindStatic();
    applyI18n();
    startClock();
    if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.indexOf('YOUR_PROJECT') !== -1) {
      document.body.innerHTML =
        '<div style="max-width:640px;margin:80px auto;padding:32px;font-family:-apple-system,sans-serif">' +
        '<h1>' + esc(t('setupTitle')) + '</h1>' +
        '<p>' + t('setupBody') + '</p></div>';
      return;
    }
    supabase = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    // 페이지가 열릴 때마다(새로고침 포함) 항상 잠금 화면을 먼저 보여줌
    showLock();
  }

  function showLock() {
    $('screenPw').value = '';
    setMsg('screenMsg');
    $('lockOverlay').classList.remove('hidden');
    setTimeout(function () { $('screenPw').focus(); }, 100);
  }

  async function unlockScreen() {
    sessionStorage.setItem('jimoco_unlocked', '1');
    resetFailCount();
    $('lockOverlay').classList.add('hidden');
    /* 관리자 세션이면 전체 직원 RPC 한 번으로 끝; 실패(세션 만료 등)할 때만 기본 목록 */
    if (managerAuthed && mgrToken) await refreshFullEmployees();
    if (!allEmployees.length) await loadEmployees();
    renderClock();
    if (managerAuthed) showManager(false);
    setPeriod('month');
  }

  function bindStatic() {
    $('logoBtn').addEventListener('click', goHome);
    $('langToggle').addEventListener('click', function () {
      setLang(lang === 'ko' ? 'en' : 'ko');
    });
    $('managerBtn').addEventListener('click', function () {
      if (managerAuthed) { showManager(true); return; }
      $('loginUser').value = '';
      $('loginPin').value = '';
      setMsg('loginMsg');
      openModal('loginModal');
      setTimeout(function () { $('loginPin').focus(); }, 100);
    });
    $('loginBtn').addEventListener('click', tryLogin);
    $('loginPin').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryLogin(); });
    $('logoutBtn').addEventListener('click', function () {
      managerAuthed = false;
      managerRole = 'owner';
      mgrToken = null;
      sessionStorage.removeItem('jimoco_mgr');
      sessionStorage.removeItem('jimoco_mgr_user');
      sessionStorage.removeItem('jimoco_mgr_token');
      goHome();
    });

    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { b.closest('.modal').classList.add('hidden'); });
    });

    $('shiftSave').addEventListener('click', saveShift);
    /* 쉬프트 유형 버튼 3세트 (출퇴근 입력 · 마감 정산 · 관리자 근무 수정) */
    [['data-shift-type', setShiftType], ['data-co-shift-type', setCoShiftType],
      ['data-edit-shift-type', setEditShiftType]].forEach(function (p) {
      document.querySelectorAll('[' + p[0] + ']').forEach(function (b) {
        b.addEventListener('click', function () { p[1](b.getAttribute(p[0])); });
      });
    });
    /* 출퇴근 화면 직원 행: 렌더할 때마다 다시 묶지 않도록 한 번만 위임 */
    $('view-clock').addEventListener('click', function (e) {
      var b = e.target.closest('[data-io], [data-self-edit], [data-history], .emp-line');
      if (!b) return;
      var emp = empById(b.getAttribute('data-io') || b.getAttribute('data-self-edit') ||
        b.getAttribute('data-history') || b.getAttribute('data-id'));
      if (!emp) return;
      if (b.hasAttribute('data-self-edit')) openStaffEdit(emp);
      else if (b.hasAttribute('data-history')) openEmpHistory(emp);
      else openShiftModal(emp);
    });
    $('view-records').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rec]');
      var emp = b && empById(b.getAttribute('data-rec'));
      if (emp) openEmpHistory(emp);
    });
    /* 직원 관리 모달: 카드(또는 수정 버튼) 누르면 폼에 채우기 */
    ['mKitchenList', 'mServerList'].forEach(function (id) {
      $(id).addEventListener('click', function (e) {
        var c = e.target.closest('.emp-card');
        var emp = c && empById(c.getAttribute('data-id'));
        if (emp) fillEmpForm(emp);
      });
    });
    /* 관리자 권한 계정 목록 (오너 전용) */
    $('managerList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-toggle-mgr], [data-save-mgr], [data-approve-mgr], [data-del-mgr]');
      if (!b) return;
      if (b.hasAttribute('data-toggle-mgr')) {
        var body = $('mgrBody_' + b.getAttribute('data-toggle-mgr'));
        if (!body) return;
        var open = body.hidden;
        body.hidden = !open;
        var chev = b.querySelector('.mgr-chev');
        if (chev) chev.textContent = open ? '▾' : '▸';
      } else if (b.hasAttribute('data-save-mgr')) saveManager(b.getAttribute('data-save-mgr'));
      else if (b.hasAttribute('data-approve-mgr')) approveManager(b.getAttribute('data-approve-mgr'));
      else delManager(b.getAttribute('data-del-mgr'), b.getAttribute('data-username'));
    });
    $('openCloseout').addEventListener('click', openCloseoutModal);
    $('openTodayCo').addEventListener('click', openTodayCoModal);
    $('todayCoDateInput').addEventListener('change', function () {
      if ($('todayCoDateInput').value) { todayCoSelDate = $('todayCoDateInput').value; loadTodayCo(todayCoSelDate); }
    });
    $('coSave').addEventListener('click', saveCloseoutModal);
    $('openEmpModal').addEventListener('click', openEmpModal);
    $('openEmpPendingBtn').addEventListener('click', openEmpModal);
    $('empForm').addEventListener('submit', saveEmployee);
    $('empCsvBtn').addEventListener('click', exportEmpCsv);
    $('empReset').addEventListener('click', resetEmpForm);
    $('empDelete').addEventListener('click', deleteEmployee);

    document.querySelectorAll('.tabbar .tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        if (tab.dataset.tab === 'pin' && managerRole !== 'owner') return; /* 오너 전용 */
        if (tab.dataset.tab === 'calendar' && managerRole !== 'owner') return; /* 오너 전용 */
        document.querySelectorAll('.tabbar .tab').forEach(function (x) { x.classList.remove('active'); });
        tab.classList.add('active');
        document.querySelectorAll('.tab-panel').forEach(function (p) { p.classList.add('hidden'); });
        $('tab-' + tab.dataset.tab).classList.remove('hidden');
        if (tab.dataset.tab === 'pin' && managerRole === 'owner') loadPwManager();
        if (tab.dataset.tab === 'calendar' && managerRole === 'owner') loadCalendar();
        if (tab.dataset.tab === 'closeout') {
          if (!$('coMonth').value) $('coMonth').value = todayStr().slice(0, 7);
          loadCloseouts();
        }
        if (tab.dataset.tab === 'reservations') loadBlockedDates();
        if (tab.dataset.tab === 'sales') {
          if (!$('salesMonth').value) $('salesMonth').value = todayStr().slice(0, 7);
          loadSales();
        }
      });
    });

    document.querySelectorAll('[data-period]').forEach(function (b) {
      b.addEventListener('click', function () { setPeriod(b.dataset.period); });
    });
    $('payLoad').addEventListener('click', loadPayroll);
    /* 날짜 바꾸면 자동 조회 (조회 버튼 생략) */
    $('payStart').addEventListener('change', loadPayroll);
    $('payEnd').addEventListener('change', loadPayroll);
    $('coMonth').addEventListener('change', loadCloseouts);
    $('salesLoad').addEventListener('click', loadSales);
    $('salesMonth').addEventListener('change', loadSales);
    $('salesDate').addEventListener('change', function () {
      var d = $('salesDate').value;
      if (d && $('salesMonth').value !== d.slice(0, 7)) $('salesMonth').value = d.slice(0, 7);
      loadSales();
    });
    $('payCsv').addEventListener('click', exportCSV);
    document.querySelectorAll('.role-filter').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('.role-filter').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        payrollRoleFilter = b.dataset.role;
        renderPayroll();
      });
    });
    $('bonusDetailToggle').addEventListener('change', function () {
      showBonusDetail = !$('bonusDetailToggle').checked;
      renderPayroll();
    });
    $('pinChangeBtn').addEventListener('click', changeOwnerPassword);
    $('ownerUserSaveBtn').addEventListener('click', saveOwnerUsername);
    $('mgrAddBtn').addEventListener('click', addManager);
    $('screenPwChangeBtn').addEventListener('click', changeScreenPassword);
    $('masterPinChangeBtn').addEventListener('click', changeMasterPin);
    bindPwViewer('showMasterPinBtn', 'master_pin', 'viewMasterPin');
    $('editFulltime').addEventListener('change', function () { $('editEveningRow').classList.toggle('hidden', !this.checked); });
    $('shiftFulltime').addEventListener('change', function () { $('shiftEveningRow').classList.toggle('hidden', !this.checked); });
    bindPwViewer('showScreenPwBtn', 'screen_password', 'viewScreenPw');
    bindPwViewer('showOwnerPwBtn', 'manager_pin', 'viewOwnerPw');
    /* 관리자 로그인 모달: 회원가입 / 비밀번호 찾기 */
    $('openSignup').addEventListener('click', openSignup);
    $('closeSignup').addEventListener('click', function () { closeModal('signupModal'); });
    $('signupBtn').addEventListener('click', doSignup);
    $('openReset').addEventListener('click', openReset);
    $('closeReset').addEventListener('click', function () { closeModal('resetModal'); });
    $('sendCodeBtn').addEventListener('click', sendResetCode);
    $('doResetBtn').addEventListener('click', doResetPassword);
    $('pinGateOk').addEventListener('click', checkPinGate);
    $('noticeAckBtn').addEventListener('click', ackCurrentNotice);
    $('bdAddBtn').addEventListener('click', addBlockedDate);
    $('pinSetupOk').addEventListener('click', doPinSetup);
    $('pinSetupInput2').addEventListener('keydown', function (e) { if (e.key === 'Enter') doPinSetup(); });
    $('pinGateInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') checkPinGate(); });
    $('pinForgotLink').addEventListener('click', openPinReset);
    $('pinSendCodeBtn').addEventListener('click', sendPinResetCode);
    $('pinDoResetBtn').addEventListener('click', doPinReset);
    $('staffEditSave').addEventListener('click', saveStaffEdit);
    $('histPrev').addEventListener('click', function () { histPeriod = shiftSemiPeriod(histPeriod, -1); renderHistory(); });
    $('histNext').addEventListener('click', function () { histPeriod = shiftSemiPeriod(histPeriod, 1); renderHistory(); });
    $('calPrev').addEventListener('click', function () { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); calSelected = null; $('calDetail').innerHTML = ''; loadCalendar(); });
    $('calNext').addEventListener('click', function () { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); calSelected = null; $('calDetail').innerHTML = ''; loadCalendar(); });
    $('calEmp').addEventListener('change', function () { calEmpId = this.value; renderCalendar(); });
    $('calGrid').addEventListener('click', function (e) {
      var cell = e.target.closest('[data-cal-day]');
      if (!cell) return;
      calSelected = cell.getAttribute('data-cal-day');
      renderCalendar();
      renderCalDetail();
    });
    /* 새 직원 등록 (출근 화면) */
    $('openEmpReg').addEventListener('click', openEmpReg);
    $('closeEmpReg').addEventListener('click', function () { closeModal('empRegModal'); });
    $('empRegBtn').addEventListener('click', doEmpReg);
    var eab = $('empApprove');
    if (eab) eab.addEventListener('click', doApproveEmployee);
    $('screenUnlockBtn').addEventListener('click', tryUnlock);
    $('screenPw').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryUnlock(); });
    // 비밀번호 눈알 토글 (정적 입력칸 + 직원 PIN·관리자 계정 목록의 동적 입력칸 모두)
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.pw-eye');
      var inp = btn && btn.parentElement.querySelector('input');
      if (!inp) return;
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.textContent = show ? '🙈' : '👁';
    });
    $('editShiftSave').addEventListener('click', saveEditedShift);
    $('editShiftDelete').addEventListener('click', deleteShift);
    $('coLoad').addEventListener('click', loadCloseouts);
    $('wdAddBtn').addEventListener('click', openWithdrawModal);
    $('wdSave').addEventListener('click', saveWithdrawal);
    $('wdPw').addEventListener('keydown', function (e) { if (e.key === 'Enter') saveWithdrawal(); });
    /* 예약 모달 (출퇴근 화면·예약 탭 공용) */
    $('openRes').addEventListener('click', openResModal);
    document.querySelectorAll('.ctab').forEach(function (b) {
      b.addEventListener('click', function () { switchClockTab(b.getAttribute('data-ctab')); });
    });
    $('moreRes').addEventListener('click', openResModal);
    /* 시간표 모달 (구글시트 연동) */
    $('openSched').addEventListener('click', openSchedule);
    $('moreSched').addEventListener('click', openSchedule);
    $('schedClose').addEventListener('click', function () { closeModal('schedModal'); });
    $('schedRefresh').addEventListener('click', function () { loadSchedule(); });
    $('moreCloseout').addEventListener('click', openCloseoutModal);
    $('moreTodayCo').addEventListener('click', openTodayCoModal);
    $('moreEmpReg').addEventListener('click', openEmpReg);
    $('moreAdmin').addEventListener('click', function () { $('managerBtn').click(); });
    $('openResFromTab').addEventListener('click', openResModal);
    $('resClose').addEventListener('click', function () { closeModal('resModal'); });
    initResTimeSlots();
    resetResForm(); /* 날짜 기본값 = 오늘 */
    $('resSave').addEventListener('click', saveReservation);
    $('resReset').addEventListener('click', resetResForm);
    $('resPrevMonth').addEventListener('click', function () { moveResMonth(-1); });
    $('resNextMonth').addEventListener('click', function () { moveResMonth(1); });
    $('resList').addEventListener('click', function (e) {
      var cd = e.target.closest('[data-cal-date]');
      if (cd) { resSelDate = cd.getAttribute('data-cal-date'); renderReservations(); return; }
      var eb = e.target.closest('[data-edit-res]');
      if (eb) { editReservation(eb.getAttribute('data-edit-res')); return; }
      var pb = e.target.closest('[data-print-res]');
      if (pb) { printOneReservation(pb.getAttribute('data-print-res')); return; }
      var db = e.target.closest('[data-del-res]');
      if (db) { deleteReservation(db.getAttribute('data-del-res')); return; }
      var tg = e.target.closest('[data-res-toggle]');
      if (tg) {
        var tid = tg.getAttribute('data-res-toggle');
        resExpandedId = (resExpandedId === tid) ? null : tid;
        renderReservations();
      }
    });
    ['shiftIn', 'shiftOut', 'shiftDate'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        recalcCloseout();
      });
    });
    ['coTotalSales', 'coCashSales', 'coOpening', 'coTips', 'coDate', 'coPurchases'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        if (id === 'coDate') fetchPrevCounted($('coDate').value);
        recalcCloseout();
      });
    });
    DENOMS.forEach(function (d) {
      $(d.id).addEventListener('input', recalcCloseout);
    });
    $('coEmp').addEventListener('change', function () { syncCoEmp2($('coEmp2').value); recalcCloseout(); });
    $('coEmp2').addEventListener('change', recalcCloseout);
    /* 급여명세서 (오너 전용) */
    $('openPayProfiles').addEventListener('click', openPayProfiles);
    $('openPayStubs').addEventListener('click', openPayStubs);
    $('ppForm').addEventListener('submit', savePayProfile);
    $('ppReset').addEventListener('click', resetPayProfileForm);
    $('ppList').addEventListener('click', function (e) {
      var c = e.target.closest('[data-pp]');
      var pf = c && payProfiles.find(function (x) { return x.id === c.getAttribute('data-pp'); });
      if (pf) fillPayProfileForm(pf);
    });
    $('psPrint').addEventListener('click', openPayStubPrint);
    $('psFinalize').addEventListener('click', finalizePayStubs);
    $('confirmOk').addEventListener('click', function () { closeConfirm(true); });
    $('confirmCancel').addEventListener('click', function () { closeConfirm(false); });
    /* 근무시간 확인 */
    $('hcOk').addEventListener('click', function () { saveHoursConfirm('ok'); });
    $('hcWrong').addEventListener('click', function () {
      $('hcBtns').classList.add('hidden');
      $('hcWrongBox').classList.remove('hidden');
      $('hcNote').focus();
    });
    $('hcSendWrong').addEventListener('click', function () { saveHoursConfirm('wrong'); });
    $('wageTable').addEventListener('click', function (e) {
      var b = e.target.closest('[data-hc-note]');
      if (b) toast(b.getAttribute('data-hc-note'));
    });
  }

  /* 앱 공용 확인 창: appConfirm(문구).then(ok => ...) — window.confirm 대신 */
  var confirmResolve = null;
  function appConfirm(text) {
    $('confirmText').textContent = text;
    openModal('confirmModal');
    return new Promise(function (resolve) { confirmResolve = resolve; });
  }
  function closeConfirm(ok) {
    closeModal('confirmModal');
    var r = confirmResolve; confirmResolve = null;
    if (r) r(ok);
  }

  function goHome() {
    document.querySelectorAll('.modal').forEach(function (m) { m.classList.add('hidden'); });
    $('view-manager').classList.add('hidden');
    var ct = $('clockTabbar'); if (ct) ct.classList.remove('hidden');
    switchClockTab('clock');
    window.scrollTo(0, 0);
  }

  function showManager(toPayroll) {
    $('view-clock').classList.add('hidden');
    $('view-records').classList.add('hidden');
    $('view-more').classList.add('hidden');
    var ctb = $('clockTabbar'); if (ctb) ctb.classList.add('hidden');
    $('view-manager').classList.remove('hidden');
    /* 매니저 직급은 비밀번호 관리·달력 탭 숨김 (오너 전용) */
    var pinBtn = $('pinTabBtn');
    if (pinBtn) pinBtn.style.display = (managerRole === 'owner') ? '' : 'none';
    var calBtn = $('calTabBtn');
    if (calBtn) calBtn.style.display = (managerRole === 'owner') ? '' : 'none';
    $('payStubRow').classList.toggle('hidden', managerRole !== 'owner');
    if (managerRole !== 'owner') {
      var pinPanel = $('tab-pin');
      if (pinPanel && !pinPanel.classList.contains('hidden')) {
        pinPanel.classList.add('hidden');
        document.querySelectorAll('.tabbar .tab').forEach(function (x) { x.classList.remove('active'); });
        var first = document.querySelector('.tabbar .tab[data-tab="payroll"]');
        if (first) { first.classList.add('active'); $('tab-payroll').classList.remove('hidden'); }
      }
    }
    window.scrollTo(0, 0);
  }

  /* ---------- 직원 목록 ---------- */
  async function loadEmployees() {
    var res = await supabase.from('employees').select('*').eq('active', true).order('name');
    if (res.error) { toast(t('toastEmpFail')); return; }
    employees = res.data || [];
  }

  function servers() { return employees.filter(function (e) { return e.role === 'server'; }); }
  function kitchen() { return employees.filter(function (e) { return e.role !== 'server'; }); }
  function empById(id) { return employees.find(function (x) { return x.id === id; }); }

  var todayWorked = {};
  var todayWorkedAt = 0;
  async function loadTodayWorked() {
    if (!supabase) return; /* 시작 직후(잠금 화면 전) 첫 렌더에서는 아직 연결 전 */
    try {
      var res = await supabase.from('shifts').select('employee_id').eq('work_date', todayStr());
      if (res.error) return;
      var set = {};
      (res.data || []).forEach(function (r) { set[r.employee_id] = true; });
      todayWorked = set;
      todayWorkedAt = Date.now();
      document.querySelectorAll('[data-chip]').forEach(function (chip) {
        var on = !!todayWorked[chip.getAttribute('data-chip')];
        chip.className = 'stchip' + (on ? ' on' : '');
        chip.textContent = t(on ? 'chipToday' : 'chipOff');
      });
    } catch (e) { /* 상태 표시만 생략 */ }
  }
  function empRowHtml(e) {
    var on = !!todayWorked[e.id];
    return '<div class="emp-line-row"><div class="emp-main">' +
      '<button class="emp-line" data-id="' + e.id + '">' + esc(e.name) + '</button>' +
      '<div class="emp-sub"><button type="button" class="emp-mini" data-history="' + e.id + '">' + esc(t('histBtn')) + '</button>' +
      '<span class="sep">\u00b7</span><button type="button" class="emp-mini" data-self-edit="' + e.id + '">' + esc(t('edit')) + '</button></div></div>' +
      '<span class="stchip' + (on ? ' on' : '') + '" data-chip="' + e.id + '">' + esc(t(on ? 'chipToday' : 'chipOff')) + '</span>' +
      '<button type="button" class="iobtn" data-io="' + e.id + '">' + esc(t('timeInput')) + '</button></div>';
  }
  function renderClock() {
    var sv = servers(), kt = kitchen();
    $('serverCount').textContent = countLabel(sv.length);
    $('kitchenCount').textContent = countLabel(kt.length);
    $('serverList').innerHTML = sv.map(empRowHtml).join('');
    $('kitchenList').innerHTML = kt.map(empRowHtml).join('');
    if (Date.now() - todayWorkedAt > 20000) loadTodayWorked();
  }

  /* ---------- 하단 탭 (출퇴근 껍데기) ---------- */
  function switchClockTab(tab) {
    if (tab === 'closeout') { openCloseoutModal(); return; }
    $('view-clock').classList.toggle('hidden', tab !== 'clock');
    $('view-records').classList.toggle('hidden', tab !== 'records');
    $('view-more').classList.toggle('hidden', tab !== 'more');
    document.querySelectorAll('.ctab').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-ctab') === tab);
    });
    if (tab === 'records') renderRecords();
    window.scrollTo(0, 0);
  }
  function renderRecords() {
    var sv = servers(), kt = kitchen();
    $('recServerCount').textContent = countLabel(sv.length);
    $('recKitchenCount').textContent = countLabel(kt.length);
    var html = function (e) {
      return '<button type="button" class="rec-row" data-rec="' + e.id + '"><span class="rec-nm">' + esc(e.name) + '</span><span class="arr">\u203a</span></button>';
    };
    $('recServerList').innerHTML = sv.map(html).join('');
    $('recKitchenList').innerHTML = kt.map(html).join('');
  }

  /* ---------- 출퇴근 입력 ---------- */
  var pinGateEmp = null;
  var pinGatePurpose = 'shift'; /* 'shift' = 출퇴근, 'edit' = 본인 정보 수정 */
  function openShiftModal(emp) {
    if (emp.has_pin) { openPinGate(emp, 'shift'); return; }
    openShiftForm(emp);
  }
  function openStaffEdit(emp) {
    /* PIN이 없으면 게이트부터: 마스터 PIN이면 바로 통과, 아니면 최초 설정으로 안내 */
    openPinGate(emp, 'edit', !emp.has_pin);
  }

  /* ---------- 직원 PIN 최초 설정 (PIN 없으면 기록·수정 전에 먼저 설정) ---------- */
  var pinSetupEmp = null;
  var pinSetupPurpose = 'history';
  function openPinSetup(emp, purpose) {
    pinSetupEmp = emp;
    pinSetupPurpose = purpose || 'history';
    pinGatePurpose = pinSetupPurpose;
    $('pinSetupName').textContent = emp.name;
    $('pinSetupInput').value = '';
    $('pinSetupInput2').value = '';
    setMsg('pinSetupMsg');
    openModal('pinSetupModal');
    setTimeout(function () { $('pinSetupInput').focus(); }, 50);
  }
  /* PIN을 새로 만든 직원: 목록에도 PIN 있음 표시 + 이번 세션 확인된 PIN으로 */
  function markPinSet(emp, pin) {
    emp.has_pin = true;
    verifiedPin = pin; verifiedPinEmpId = emp.id;
    var e2 = empById(emp.id);
    if (e2) e2.has_pin = true;
  }
  async function doPinSetup() {
    var msg = setMsg('pinSetupMsg');
    if (!pinSetupEmp) return;
    var pin = $('pinSetupInput').value.trim(), pin2 = $('pinSetupInput2').value.trim();
    if (!validPin(pin)) { msg.textContent = t('badPin'); return; }
    if (pin !== pin2) { msg.textContent = t('pwMismatch'); return; }
    var ok = await rpcSafe('set_emp_pin_initial', { p_emp: pinSetupEmp.id, p_new_pin: pin });
    if (!ok) { msg.textContent = t('saveFail'); return; }
    markPinSet(pinSetupEmp, pin);
    closeModal('pinSetupModal');
    gateNoticesThenRoute(pinSetupEmp, pinSetupPurpose);
  }
  /* ---------- 업데이트 공지 게이트 ----------
     PIN 확인 직후, 아직 확인 안 한 공지가 있으면 배너를 띄우고
     [확인했어요]를 눌러야 원래 가려던 화면으로 진행된다 (직원별 기록). */
  var noticeQueue = [];
  var noticeRoute = null;
  function routeAfterPin(emp, purpose) {
    if (purpose === 'edit') openStaffEditForm(emp);
    else if (purpose === 'history') openHistoryModal(emp);
    else if (purpose === 'hours') continueHoursCheck(emp);
    else openShiftForm(emp);
  }
  async function gateNoticesThenRoute(emp, purpose) {
    var list = await rpcSafe('pending_notices', { p_emp: emp.id, p_pin: verifiedPin || '' });
    if (list && list.length) {
      noticeQueue = list.slice();
      noticeRoute = { emp: emp, purpose: purpose };
      showNextNotice();
    } else {
      routeAfterPin(emp, purpose);
    }
  }
  function showNextNotice() {
    var n = noticeQueue[0];
    if (!n) return;
    $('noticeTitle').textContent = n.title || '';
    var body = $('noticeBody');
    body.innerHTML = '';
    String(n.body || '').split('\n').forEach(function (line) {
      if (!line.trim()) return;
      var p = document.createElement('p');
      p.className = 'notice-line';
      p.textContent = line;
      body.appendChild(p);
    });
    setMsg('noticeMsg');
    openModal('noticeModal');
  }
  async function ackCurrentNotice() {
    var n = noticeQueue[0];
    if (!n || !noticeRoute) return;
    var ok = await rpcSafe('ack_notice', { p_emp: noticeRoute.emp.id, p_pin: verifiedPin || '', p_notice: n.id });
    if (!ok) { $('noticeMsg').textContent = t('saveFail'); return; }
    noticeQueue.shift();
    if (noticeQueue.length) { showNextNotice(); return; }
    closeModal('noticeModal');
    var r = noticeRoute; noticeRoute = null;
    routeAfterPin(r.emp, r.purpose);
  }

  /* ---------- 예약 차단 날짜 (웹사이트 연동) ---------- */
  async function loadBlockedDates() {
    var box = $('bdList');
    if (!box) return;
    var rows = await mgrRpcSafe('admin_list_blocked_dates', {});
    if (!rows) { box.innerHTML = ''; return; }
    if (!rows.length) { box.innerHTML = '<p class="view-desc">' + esc(t('bdEmpty')) + '</p>'; return; }
    box.innerHTML = rows.map(function (r) {
      var yearly = /^\d{2}-\d{2}$/.test(r.blocked_date);
      return '<div class="bd-row"><span class="bd-date">' + esc(r.blocked_date) + '</span>' +
        '<span class="bd-badge">' + esc(yearly ? t('bdEveryYear') : t('bdOnce')) + '</span>' +
        (r.note ? '<span class="bd-note">' + esc(r.note) + '</span>' : '') +
        '<button class="btn btn-ghost bd-del" data-bd="' + esc(r.blocked_date) + '">✕</button></div>';
    }).join('');
    box.querySelectorAll('.bd-del').forEach(function (b) {
      b.addEventListener('click', function () { removeBlockedDate(b.getAttribute('data-bd')); });
    });
  }
  async function addBlockedDate() {
    var msg = setMsg('bdMsg');
    var v = $('bdDate').value;
    if (!v) { msg.textContent = t('bdNeedDate'); return; }
    var stored = $('bdYearly').checked ? v.slice(5) : v;
    var ok = await mgrRpcSafe('admin_add_blocked_date', { p_date: stored, p_note: '' });
    if (!ok) { msg.textContent = t('saveFail'); return; }
    $('bdDate').value = '';
    $('bdYearly').checked = false;
    loadBlockedDates();
  }
  async function removeBlockedDate(d) {
    if (await mgrRpcSafe('admin_remove_blocked_date', { p_date: d })) loadBlockedDates();
  }

  /* 쉬프트 유형 버튼 (오픈/마감/마감 같이): attr 세트에서 v만 활성화하고 선택값 반환 */
  function pickShiftType(attr, v) {
    v = v || null;
    document.querySelectorAll('[' + attr + ']').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute(attr) === v);
    });
    return v;
  }
  /* 출퇴근 입력 쉬프트 유형 — 하나를 골라야 저장 가능 */
  var shiftTypeSel = null;
  function setShiftType(v) { shiftTypeSel = pickShiftType('data-shift-type', v); }
  function shiftTypeLabel(v) {
    return t(v === 'open' ? 'shiftOpen' : v === 'close' ? 'shiftClose' : 'shiftCloseTogether');
  }
  /* 마감 정산 쉬프트 유형 (v37): 쉬프트 기록과 같은 3가지. 표시·구분용 라벨일 뿐 급여·팁·부스터 계산에는 쓰지 않음 */
  var coShiftTypeSel = null;
  function setCoShiftType(v) { coShiftTypeSel = pickShiftType('data-co-shift-type', v); }
  function coTypeTag(v) {
    return v ? ' <span class="type-tag">' + esc(shiftTypeLabel(v)) + '</span>' : '';
  }

  /* 다음 급여에 더해 줄 시간 안내 (pay_adjustments, v46 — Jay Kim 2026-11-19, Ethan) */
  async function loadPayNote(emp) {
    var box = $('shiftPayNote');
    box.classList.add('hidden');
    box.innerHTML = '';
    var pin = verifiedPinEmpId === emp.id ? verifiedPin : '';
    var list = await rpcSafe('emp_pay_adjustments', { p_emp: emp.id, p_pin: pin });
    if (!list || !list.length || currentShiftEmp !== emp) return;
    box.innerHTML = list.map(function (a) {
      return '<p><strong>📌 ' + esc(t('payNoteTitle')) + ' (' + esc(a.period_start) + ' ~ ' + esc(a.period_end) + '): ' +
        payHhmm(a.minutes / 60) + '</strong></p>' + (a.note ? '<p>' + esc(a.note) + '</p>' : '');
    }).join('');
    box.classList.remove('hidden');
  }

  function openShiftForm(emp) {
    currentShiftEmp = emp;
    editingShiftId = null;
    setShiftType(null);
    $('shiftEmpName').textContent = emp.name;
    loadPayNote(emp);
    $('shiftDate').value = todayStr();
    $('shiftIn').value = nowHM();
    $('shiftOut').value = '';
    $('shiftFulltime').checked = false;
    $('shiftEveningStart').value = '';
    $('shiftEveningRow').classList.add('hidden');
    $('shiftFulltimeRow').classList.toggle('hidden', emp.role !== 'server');
    $('shiftTypeRow').classList.toggle('hidden', emp.role !== 'server');
    setMsg('shiftMsg');
    $('shiftModalBox').classList.toggle('wide', false);
    openModal('shiftModal');
  }
  /* 기록 화면에서 본인 근무 기록 수정 열기 (PIN은 기록 열 때 이미 확인됨) */
  function openShiftEditForm(r) {
    if (!histEmp) return;
    currentShiftEmp = histEmp;
    editingShiftId = r.id;
    /* 저장(toMs)과 같은 밴쿠버 고정 시각으로 표시 — 기기 시간대와 무관 */
    $('shiftEmpName').textContent = histEmp.name + ' · ' + t('editShiftTitle');
    setShiftType(r.shift_type || null);
    $('shiftDate').value = r.work_date || '';
    $('shiftIn').value = r.clock_in ? fmtTime(r.clock_in) : '';
    $('shiftOut').value = r.clock_out ? fmtTime(r.clock_out) : '';
    $('shiftFulltime').checked = !!r.is_fulltime;
    $('shiftEveningStart').value = r.evening_start ? fmtTime(r.evening_start) : '';
    $('shiftEveningRow').classList.toggle('hidden', !r.is_fulltime);
    $('shiftFulltimeRow').classList.toggle('hidden', histEmp.role !== 'server');
    $('shiftTypeRow').classList.toggle('hidden', histEmp.role !== 'server');
    setMsg('shiftMsg');
    $('shiftModalBox').classList.toggle('wide', false);
    openModal('shiftModal');
  }

  var pinGateAllowSetup = false;
  function openPinGate(emp, purpose, allowSetup) {
    pinGateEmp = emp;
    pinGatePurpose = purpose || 'shift';
    pinGateAllowSetup = !!allowSetup;
    $('pinGateName').textContent = emp.name;
    $('pinGateInput').value = '';
    setMsg('pinGateMsg');
    openModal('pinGateModal');
    setTimeout(function () { $('pinGateInput').focus(); }, 50);
  }
  async function checkPinGate() {
    var msg = setMsg('pinGateMsg');
    if (!pinGateEmp) return;
    var pin = $('pinGateInput').value;
    var ok = await rpcSafe('check_emp_pin', { p_emp: pinGateEmp.id, p_pin: pin });
    if (ok) {
      verifiedPin = pin; verifiedPinEmpId = pinGateEmp.id;
      closeModal('pinGateModal');
      gateNoticesThenRoute(pinGateEmp, pinGatePurpose);
    } else if (pinGateAllowSetup) {
      /* 본인 PIN이 아직 없는 직원: 마스터 PIN도 아니면 최초 PIN 설정으로 이동 */
      closeModal('pinGateModal');
      openPinSetup(pinGateEmp, pinGatePurpose);
    } else {
      msg.textContent = t('pinWrong');
    }
  }

  /* ---------- 비밀번호·PIN 찾기 공용 (이메일 인증 코드) ----------
     prefix 'reset' = 관리자 비밀번호, 'pinReset' = 직원 PIN (각각 #prefixModal/Step1/Step2/Msg) */
  function openResetModal(prefix) {
    $(prefix + 'Step1').classList.remove('hidden');
    $(prefix + 'Step2').classList.add('hidden');
    setMsg(prefix + 'Msg');
    openModal(prefix + 'Modal');
  }
  async function requestResetCode(prefix, key, noEmailKey) {
    var msg = setMsg(prefix + 'Msg');
    var r = await rpcSafe('request_reset_code', { p_key: key });
    if (!r || !r.ok) { msg.textContent = (r && r.no_email) ? t(noEmailKey) : t('saveFail'); return; }
    $(prefix + 'Step1').classList.add('hidden');
    $(prefix + 'Step2').classList.remove('hidden');
    setMsg(msg, t('codeSent'), true);
  }
  /* 새 값 검사 + 코드 확인 후 저장. 성공하면 true (메시지는 호출한 쪽에서) */
  async function completeResetCode(prefix, key, code, secret, secret2, isValid, ruleKey) {
    var msg = setMsg(prefix + 'Msg');
    if (!isValid(secret)) { msg.textContent = t(ruleKey); return false; }
    if (secret !== secret2) { msg.textContent = t('pwMismatch'); return false; }
    var ok = await rpcSafe('complete_reset', { p_key: key, p_code: code, p_new_secret: secret });
    if (!ok) { msg.textContent = t('codeFail'); return false; }
    return true;
  }
  function validPin(v) { return /^\d{4,8}$/.test(v); }

  /* 직원 PIN 찾기 */
  var pinResetEmp = null;
  function openPinReset() {
    if (!pinGateEmp) return;
    pinResetEmp = pinGateEmp;
    closeModal('pinGateModal');
    $('pinResetName').textContent = pinResetEmp.name;
    openResetModal('pinReset');
  }
  function sendPinResetCode() {
    if (pinResetEmp) requestResetCode('pinReset', 'pin:' + pinResetEmp.id, 'noEmailForPin');
  }
  async function doPinReset() {
    if (!pinResetEmp) return;
    var pin = $('pinRsPin').value.trim();
    var ok = await completeResetCode('pinReset', 'pin:' + pinResetEmp.id, $('pinRsCode').value.trim(),
      pin, $('pinRsPin2').value.trim(), validPin, 'badPin');
    if (!ok) return;
    markPinSet(pinResetEmp, pin);
    closeModal('pinResetModal');
    gateNoticesThenRoute(pinResetEmp, pinGatePurpose);
  }

  /* ---------- 직원 본인 정보 수정 (시급·직군 제외) ---------- */
  var staffEditEmp = null;
  async function openStaffEditForm(emp) {
    staffEditEmp = emp;
    var d = (await rpcSafe('get_emp_self', { p_emp: emp.id, p_pin: verifiedPin || '' })) || emp;
    $('seName').value = d.name || '';
    $('sePhone').value = d.phone || '';
    $('seEmail').value = d.email || '';
    $('seAddress').value = d.address || '';
    $('seSin').value = d.sin || '';
    $('seBirthday').value = d.birthday || '';
    $('sePin').value = '';
    setMsg('staffEditMsg');
    openModal('staffEditModal');
  }
  async function saveStaffEdit() {
    var msg = setMsg('staffEditMsg');
    if (!staffEditEmp) return;
    var name = $('seName').value.trim();
    if (!name) { msg.textContent = t('needName'); return; }
    var pin = $('sePin').value.trim();
    if (pin && !validPin(pin)) { msg.textContent = t('badPin'); return; }
    var row = {
      name: name,
      phone: val('sePhone'),
      email: val('seEmail'),
      address: val('seAddress'),
      sin: val('seSin'),
      birthday: val('seBirthday') || null
    };
    if (pin) row.pin = pin;
    var ok = await rpcSafe('update_emp_self', { p_emp: staffEditEmp.id, p_pin: verifiedPin || '', p_row: row });
    if (!ok) { msg.textContent = t('saveFail'); return; }
    if (pin) { verifiedPin = pin; verifiedPinEmpId = staffEditEmp.id; }
    staffEditEmp.has_pin = true;
    await reloadEmployees();
    renderClock();
    closeModal('staffEditModal');
    toast(t('toastSaved'));
  }

  /* ---------- 직원 본인 근무 기록 (세미 먼슬리: 1~15일 / 16일~말일) ---------- */
  var histEmp = null;
  var histPeriod = null; /* {start: Date, end: Date} */

  function semiPeriod(date) {
    var y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
    if (d <= 15) return { start: new Date(y, m, 1), end: new Date(y, m, 15) };
    return { start: new Date(y, m, 16), end: new Date(y, m + 1, 0) };
  }
  function shiftSemiPeriod(p, dir) {
    var y = p.start.getFullYear(), m = p.start.getMonth();
    if (dir < 0) {
      if (p.start.getDate() === 16) return { start: new Date(y, m, 1), end: new Date(y, m, 15) };
      var pe = new Date(y, m, 0);
      return { start: new Date(pe.getFullYear(), pe.getMonth(), 16), end: pe };
    }
    if (p.start.getDate() === 1) return { start: new Date(y, m, 16), end: new Date(y, m + 1, 0) };
    return { start: new Date(y, m + 1, 1), end: new Date(y, m + 1, 15) };
  }

  function openEmpHistory(emp) {
    /* PIN이 없으면 게이트부터: 마스터 PIN이면 바로 통과, 아니면 최초 설정으로 안내 */
    openPinGate(emp, 'history', !emp.has_pin);
  }

  function openHistoryModal(emp) {
    histEmp = emp;
    histPeriod = semiPeriod(vancouverNow());
    $('histEmpName').textContent = emp.name;
    openModal('historyModal');
    renderHistory();
  }

  var histCtx = { day_shifts: [], closeouts: [] };

  async function renderHistory() {
    if (!histEmp || !histPeriod) return;
    var s = histPeriod.start, e = histPeriod.end;
    $('histPeriod').textContent = (s.getMonth() + 1) + '/' + s.getDate() + ' ~ ' + (e.getMonth() + 1) + '/' + e.getDate();
    var cur = semiPeriod(vancouverNow());
    $('histNext').disabled = (s.getTime() === cur.start.getTime());
    $('histList').innerHTML = '';
    $('histTotal').textContent = '';
    var data = await rpcSafe('emp_history', {
      p_emp: histEmp.id, p_pin: verifiedPin || '', p_from: fmtYMD(s), p_to: fmtYMD(e)
    });
    var rows = (data && data.mine) || [];
    histCtx = data || { day_shifts: [], closeouts: [] };
    if (!rows.length) {
      $('histList').innerHTML = '<p class="muted">' + esc(t('histNone')) + '</p>';
      return;
    }
    var wd = t('wdays');
    var totalH = 0, totalBoost = 0, totalWage = 0;
    $('histList').innerHTML = rows.map(function (r) {
      var ci = new Date(r.clock_in), co = new Date(r.clock_out);
      var h = (co - ci) / 3600000;
      totalH += h;
      var d = new Date(r.work_date + 'T12:00:00');
      var probe = Object.assign({}, r, { employees: { name: histEmp.name, role: histEmp.role, hourly_rate_cents: histEmp.hourly_rate_cents } });
      var boostC = effectiveBoosterCents(probe, histCtx.day_shifts, histCtx.closeouts);
      var ftC = isStatHoliday(r.work_date) ? 0 : fulltimeBoosterCents(probe);
      var tag = '';
      if (boostC > 0) {
        totalBoost += boostC;
        tag = '<span class="boost-tag">' + esc(t('boostMark')) +
          (ftC > 0 && r.evening_start ? ' +' + esc(t('fulltimeShort')) + ' ' + fmtTime(r.evening_start) + '~' + fmtTime(r.clock_out) : '') +
          ' · $' + dollars(boostC) + '</span>';
      }
      var rateC = histEmp.hourly_rate_cents || 0;
      var holC = isStatHoliday(r.work_date) ? Math.round(h * rateC * 0.5) : 0;
      var wageC = Math.round(h * rateC) + holC + boostC;
      totalWage += wageC;
      var typeTag = r.shift_type ? '<span class="type-tag">' + esc(shiftTypeLabel(r.shift_type)) + '</span>' : '';
      return '<div class="hist-row' + (boostC > 0 ? ' boost' : '') + '"><span>' + (d.getMonth() + 1) + '/' + d.getDate() + ' (' + wd[d.getDay()] + ')</span>' +
        '<span>' + fmtTime(r.clock_in) + ' ~ ' + fmtTime(r.clock_out) + '</span>' +
        '<span class="hist-h">' + h.toFixed(1) + 'h</span>' + typeTag + tag +
        '<span class="hist-wage">' + esc(t('calDailyPay')) + ' $' + dollars(wageC) + '</span>' +
        '<button class="btn btn-chip" data-edit-shift="' + r.id + '">' + esc(t('edit')) + '</button>' +
        '<button class="btn btn-chip btn-danger" data-del-shift="' + r.id + '">' + esc(t('del')) + '</button></div>';
    }).join('');
    $('histList').querySelectorAll('[data-edit-shift]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = rows.find(function (x) { return x.id === b.getAttribute('data-edit-shift'); });
        if (r) openShiftEditForm(r);
      });
    });
    $('histList').querySelectorAll('[data-del-shift]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = rows.find(function (x) { return x.id === b.getAttribute('data-del-shift'); });
        if (r) deleteOwnShift(r);
      });
    });
    $('histTotal').textContent = t('histTotal') + ': ' + totalH.toFixed(1) + 'h · ' + rows.length + t('histDays') +
      (totalBoost > 0 ? ' · ' + t('boostMark') + ' $' + dollars(totalBoost) : '') +
      ' · ' + t('histWageTotal') + ' $' + dollars(totalWage);
  }

  /* 직원 본인 기록 삭제 (중복 입력 정리용, v51) — PIN은 기록 열 때 이미 확인됨 */
  async function deleteOwnShift(r) {
    if (!histEmp) return;
    var d = new Date(r.work_date + 'T12:00:00');
    var label = (d.getMonth() + 1) + '/' + d.getDate() + '  ' + fmtTime(r.clock_in) + ' ~ ' + fmtTime(r.clock_out);
    if (!confirm(t('confirmDelShift') + '\n' + label)) return;
    var ok = await rpcSafe('emp_delete_shift', { p_emp: histEmp.id, p_pin: verifiedPin || '', p_id: r.id });
    if (!ok) { toast(t('delFail').replace(/:\s*$/, '')); return; }
    toast(t('toastDeleted'));
    renderHistory();
  }

  /* ---------- 오너 전용 달력: 날짜별 근무시간·팁 ---------- */
  var calMonth = null; /* Date: 표시 중인 달의 1일 */
  var calData = { shifts: [], closeouts: [], names: {}, rates: {} };
  var calSelected = null; /* 'YYYY-MM-DD' */

  async function loadCalendar() {
    if (!calMonth) { var n = vancouverNow(); calMonth = new Date(n.getFullYear(), n.getMonth(), 1); }
    var y = calMonth.getFullYear(), m = calMonth.getMonth();
    var first = fmtYMD(new Date(y, m, 1)), last = fmtYMD(new Date(y, m + 1, 0));
    $('calMonthLabel').textContent = monthLabel(y, m);
    var srows = [], crows = [];
    try {
      var both = await Promise.all([
        mgrRpc('admin_shifts', { p_from: first, p_to: last }),
        mgrRpc('admin_closeouts', { p_from: first, p_to: last })
      ]);
      srows = both[0]; crows = both[1];
    } catch (e) {}
    calData.shifts = srows || [];
    calData.closeouts = crows || [];
    calData.names = {};
    calData.rates = {};
    calData.roles = {};
    calTipCache = {};
    /* 이름은 퇴사·비활성 직원까지 (과거 기록에 '?' 대신 이름). 시급·직군은 기존대로 재직 직원 기준 */
    allEmployees.forEach(function (e) { calData.names[e.id] = e.name; });
    employees.forEach(function (e) { calData.names[e.id] = e.name; calData.rates[e.id] = e.hourly_rate_cents; calData.roles[e.id] = e.role; });
    renderCalendar();
  }
  var PAY_SERVER_TIP_SHARE = 0.7; /* 서버 몫 70%, 주방 풀 30% (Jay Kim 2026-11-19) */
  /* 그날 팁은 데이터가 바뀔 때(loadCalendar)까지 날짜당 한 번만 계산 */
  var calTipCache = {};
  function calDayTipsOnce(ds) { return calTipCache[ds] || (calTipCache[ds] = calDayTips(ds)); }

  /* 그날 직원별 팁: 근무 기록 팁 우선, 없는 직원만 마감 정산 팁 사용 (이중 계산 방지)
     마감 정산이 하루 2건 이상이면 정산끼리는 먼저 합산한 뒤 근무 기록 없는 직원에게만 적용 */
  function calTipsByEmp(dateStr) {
    var byEmp = {}, coByEmp = {};
    calData.shifts.forEach(function (s) {
      if (s.work_date === dateStr && s.tips_cents) byEmp[s.employee_id] = (byEmp[s.employee_id] || 0) + s.tips_cents;
    });
    calData.closeouts.forEach(function (c) {
      if (c.work_date !== dateStr || !c.tips_cents) return;
      /* 두 번째 서버가 있으면 정산 팁을 반반 분배 (Jay Kim 2026-10-23) */
      var targets = (c.employee_id2 && c.employee_id2 !== c.employee_id)
        ? [c.employee_id, c.employee_id2] : [c.employee_id];
      var half = Math.round(c.tips_cents / 2);
      targets.forEach(function (eid, i) {
        coByEmp[eid] = (coByEmp[eid] || 0) + (targets.length === 2 ? (i === 0 ? c.tips_cents - half : half) : c.tips_cents);
      });
    });
    Object.keys(coByEmp).forEach(function (eid) {
      if (!byEmp[eid]) byEmp[eid] = coByEmp[eid];
    });
    return byEmp;
  }

  /* 그날 팁 계산: 마감 팁 = 전체 팁. 서버는 본인 팁의 70%, 주방 풀 = 전체의 30%를 주방 근무시간 비율로 분배
     (Jay Kim 2026-11-19: 시트 방식 — 예전 '서버 100% + 주방 3/7 추가'는 과지급) */
  function calDayTips(dateStr) {
    var byEmp = calTipsByEmp(dateStr);
    var gross = 0, server = 0;
    Object.keys(byEmp).forEach(function (eid) {
      if (calData.roles[eid] !== 'server') return;
      gross += byEmp[eid];
      byEmp[eid] = Math.round(byEmp[eid] * PAY_SERVER_TIP_SHARE);
      server += byEmp[eid];
    });
    var pool = gross - server;
    var kh = {}, ktot = 0;
    calData.shifts.forEach(function (s) {
      if (s.work_date !== dateStr) return;
      if (calData.roles[s.employee_id] === 'server') return;
      var h = (new Date(s.clock_out) - new Date(s.clock_in)) / 3600000;
      if (h > 0) { kh[s.employee_id] = (kh[s.employee_id] || 0) + h; ktot += h; }
    });
    /* Jo 룰 2026-10-20: 주방 풀은 주방 근무로만 분배 (오너도 서버 근무는 제외, 주방 기록 근무만 포함) */
    var shares = {}, assigned = 0, topEmp = null;
    Object.keys(kh).forEach(function (eid) { if (topEmp === null || kh[eid] > kh[topEmp]) topEmp = eid; });
    Object.keys(kh).forEach(function (eid) {
      if (eid === topEmp) return;
      shares[eid] = ktot > 0 ? Math.round(pool * kh[eid] / ktot) : 0;
      assigned += shares[eid];
    });
    if (topEmp !== null) shares[topEmp] = pool - assigned;
    return { server: server, pool: pool, shares: shares, byEmp: byEmp };
  }

  function calDayStats(dateStr) {
    var hours = 0;
    calData.shifts.forEach(function (s) {
      if (s.work_date === dateStr) hours += (new Date(s.clock_out) - new Date(s.clock_in)) / 3600000;
    });
    var dt = calDayTipsOnce(dateStr);
    return { hours: hours, tips: dt.server, kitchenTips: dt.pool };
  }

  /* 달력에서 고른 직원 ('' = 전체). 고르면 날짜 칸과 아래 목록이 그 직원의 팁만 보여준다 (v54, Jay 2026-12-18) */
  var calEmpId = '';
  /* 그날 한 직원이 받은 팁: 서버 몫(70%) 또는 주방 풀 배분 — 아래 직원별 합계(aggEmp)와 같은 계산 */
  function calEmpDayTip(eid, ds) {
    var dt = calDayTipsOnce(ds);
    return (calData.roles[eid] === 'server' ? (dt.byEmp[eid] || 0) : 0) + (dt.shares[eid] || 0);
  }
  function calEmpDayHours(eid, ds) {
    var h = 0;
    calData.shifts.forEach(function (s) {
      if (s.work_date === ds && s.employee_id === eid) h += (new Date(s.clock_out) - new Date(s.clock_in)) / 3600000;
    });
    return h;
  }
  /* 선택 목록: 이 달에 근무나 팁 기록이 있는 직원. 달을 넘겨도 고른 직원은 유지 */
  function renderCalEmpSelect() {
    var ids = {};
    calData.shifts.forEach(function (s) { ids[s.employee_id] = true; });
    calData.closeouts.forEach(function (c) {
      if (!c.tips_cents) return;
      if (c.employee_id) ids[c.employee_id] = true;
      if (c.employee_id2) ids[c.employee_id2] = true;
    });
    if (calEmpId) ids[calEmpId] = true;
    var list = Object.keys(ids).map(function (eid) { return { id: eid, name: calData.names[eid] || '?' }; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
    $('calEmp').innerHTML = '<option value="">' + esc(t('calEmpAll')) + '</option>' + list.map(function (r) {
      return '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>';
    }).join('');
    $('calEmp').value = calEmpId;
  }
  /* 고른 직원의 날짜별 팁 목록 (1–15 / 16–말일 소계) */
  function renderCalEmpTips(el) {
    var y = calMonth.getFullYear(), m = calMonth.getMonth(), wd = t('wdays');
    var last = new Date(y, m + 1, 0).getDate(), kitchen = false;
    function block(from, to) {
      var sum = 0, n = 0, rows = '';
      for (var d = from; d <= to; d++) {
        var dObj = new Date(y, m, d), ds = fmtYMD(dObj), tip = calEmpDayTip(calEmpId, ds);
        if (tip <= 0) continue;
        if (calDayTipsOnce(ds).shares[calEmpId]) kitchen = true;
        var h = calEmpDayHours(calEmpId, ds);
        sum += tip; n++;
        rows += '<tr><td>' + (m + 1) + '/' + d + ' (' + wd[dObj.getDay()] + ')</td><td>' + (h > 0 ? h.toFixed(1) + 'h' : '') +
          '</td><td>$' + dollars(tip) + '</td></tr>';
      }
      if (!n) return '';
      return '<h4 class="cal-semi-title">' + (m + 1) + '/' + from + '–' + (m + 1) + '/' + to + '</h4>' +
        '<table class="pay cal-emp-days">' + rows +
        '<tr class="sum"><td>' + esc(t('histTotal')) + '</td><td>' + n + esc(t('calEmpDays')) + '</td><td>$' + dollars(sum) + '</td></tr></table>';
    }
    var html = block(1, 15) + block(16, last);
    el.innerHTML = '<h3>' + esc(calData.names[calEmpId] || '?') + '</h3>' +
      (html || '<p class="muted">' + esc(t('calEmpNone')) + '</p>') +
      (kitchen ? '<p class="muted">' + esc(t('calEmpKitchenNote')) + '</p>' : '');
  }

  function renderCalendar() {
    renderCalEmpSelect();
    var y = calMonth.getFullYear(), m = calMonth.getMonth();
    var firstDow = new Date(y, m, 1).getDay();
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var today = todayStr();
    var html = '';
    for (var i = 0; i < firstDow; i++) html += '<div class="cal-cell empty"></div>';
    for (var d = 1; d <= daysInMonth; d++) {
      var ds = fmtYMD(new Date(y, m, d));
      var st = calEmpId
        ? { hours: calEmpDayHours(calEmpId, ds), tips: calEmpDayTip(calEmpId, ds), kitchenTips: 0 }
        : calDayStats(ds);
      var cls = 'cal-cell' + (ds === today ? ' today' : '') + (ds === calSelected ? ' selected' : '');
      html += '<button type="button" class="' + cls + '" data-cal-day="' + ds + '">' +
        '<span class="cal-day">' + d + '</span>' +
        (st.hours > 0 ? '<span class="cal-h">' + st.hours.toFixed(1) + 'h</span>' : '') +
        (st.tips > 0 ? '<span class="cal-t">$' + dollars(st.tips) + '</span>' : '') +
        (st.kitchenTips > 0 ? '<span class="cal-tk">$' + dollars(st.kitchenTips) + '</span>' : '') +
        '</button>';
    }
    $('calGrid').innerHTML = html;
    renderCalSummary();
    if (calSelected) renderCalDetail();
  }

  /* 세미 먼슬리(1–15 / 16–말일) 파트별 팁 합계 + 직원별 팁 합계 (달력은 오너 전용 탭) */
  function renderCalSummary() {
    var el = $('calSummary');
    if (!el) return;
    if (calEmpId) { renderCalEmpTips(el); return; }
    var y = calMonth.getFullYear(), m = calMonth.getMonth();
    var lastDay = new Date(y, m + 1, 0).getDate();
    function aggEmp(from, to) {
      var per = {};
      for (var d = from; d <= to; d++) {
        var dt = calDayTipsOnce(fmtYMD(new Date(y, m, d)));
        Object.keys(dt.byEmp).forEach(function (eid) {
          if (calData.roles[eid] === 'server') per[eid] = (per[eid] || 0) + dt.byEmp[eid];
        });
        Object.keys(dt.shares).forEach(function (eid) { per[eid] = (per[eid] || 0) + dt.shares[eid]; });
      }
      return Object.keys(per).map(function (eid) { return { name: calData.names[eid] || '?', amt: per[eid] }; })
        .filter(function (r) { return r.amt > 0; })
        .sort(function (a, b) { return b.amt - a.amt; });
    }
    function block(from, to) {
      var s = 0, k = 0;
      for (var d = from; d <= to; d++) {
        var dt = calDayTipsOnce(fmtYMD(new Date(y, m, d)));
        s += dt.server; k += dt.pool;
      }
      if (s + k <= 0) return '';
      var rows = aggEmp(from, to).map(function (r) {
        return '<tr><td>' + esc(r.name) + '</td><td>$' + dollars(r.amt) + '</td></tr>';
      }).join('');
      return '<p class="hist-total">' + (m + 1) + '/' + from + '–' + (m + 1) + '/' + to +
        ' · ' + esc(t('calServerTips')) + ' $' + dollars(s) +
        ' · ' + esc(t('calKitchenTips')) + ' $' + dollars(k) +
        ' · ' + esc(t('calTipsTotal')) + ' $' + dollars(s + k) + '</p>' +
        '<h4 class="cal-semi-title">' + (m + 1) + '/' + from + '–' + (m + 1) + '/' + to + ' ' + esc(t('calSemiEmp')) + '</h4>' +
        '<table class="pay cal-emp-tips">' + rows + '</table>';
    }
    el.innerHTML = block(1, 15) + block(16, lastDay);
  }

  function renderCalDetail() {
    if (!calSelected) { $('calDetail').innerHTML = ''; return; }
    var d = new Date(calSelected + 'T12:00:00');
    var wd = t('wdays');
    var dayShifts = calData.shifts.filter(function (s) { return s.work_date === calSelected; });
    var dayCloseouts = calData.closeouts.filter(function (c) { return c.work_date === calSelected; });
    var title = (d.getMonth() + 1) + '/' + d.getDate() + ' (' + wd[d.getDay()] + ')';
    if (!dayShifts.length && !dayCloseouts.length) {
      $('calDetail').innerHTML = '<h3>' + title + '</h3><p class="muted">' + esc(t('calNone')) + '</p>';
      return;
    }
    var totalH = 0, totalPayCents = 0, totalTips = 0;
    /* 그날 팁: 서버는 본인 팁, 주방은 서버팁 30% 풀을 근무시간 비율로 분배 */
    var dayTips = calDayTipsOnce(calSelected);
    var tipByEmp = dayTips.byEmp;
    totalTips = dayTips.server + dayTips.pool;
    /* 직원별 합치기 (근무 기록 + 마감만 있는 직원도 포함) */
    var empIds = [];
    dayShifts.forEach(function (s) { if (empIds.indexOf(s.employee_id) < 0) empIds.push(s.employee_id); });
    dayCloseouts.forEach(function (c) { if (empIds.indexOf(c.employee_id) < 0) empIds.push(c.employee_id); });
    var rows = empIds.map(function (eid) {
      var sub = [];
      var h = 0;
      dayShifts.forEach(function (s) {
        if (s.employee_id !== eid) return;
        var sh = (new Date(s.clock_out) - new Date(s.clock_in)) / 3600000;
        h += sh;
        sub.push(fmtTime(s.clock_in) + ' ~ ' + fmtTime(s.clock_out) + ' · ' + sh.toFixed(1) + 'h');
      });
      totalH += h;
      var rate = calData.rates[eid];
      if (h > 0 && rate != null) {
        var statDay = isStatHoliday(calSelected);
        var pay = Math.round(h * rate * (statDay ? 1.5 : 1));
        totalPayCents += pay;
        sub.push(t('calDailyPay') + ' $' + dollars(pay) + (statDay ? ' (' + esc(t('calStat')) + ')' : ''));
      }
      if (calData.roles[eid] === 'server' && tipByEmp[eid]) sub.push('<span class="tip-s">' + esc(t('tipsWord')) + ' $' + dollars(tipByEmp[eid]) + '</span>');
      if (dayTips.shares[eid]) sub.push('<span class="tip-k">' + esc(t('tipsWord')) + ' $' + dollars(dayTips.shares[eid]) + '</span>');
      return '<div class="cal-emp-row"><div class="cal-emp-top"><span class="nm">' + esc(calData.names[eid] || '?') + '</span>' +
        (h > 0 ? '<span class="hist-h">' + h.toFixed(1) + 'h</span>' : '') + '</div>' +
        (sub.length ? '<div class="cal-emp-sub">' + sub.join(' · ') + '</div>' : '') + '</div>';
    }).join('');
    $('calDetail').innerHTML = '<h3>' + title + '</h3>' + rows +
      '<p class="hist-total">' + esc(t('histTotal')) + ': ' + totalH.toFixed(1) + 'h</p>' +
      '<p class="hist-total">' + esc(t('calWageTotal')) + ': $' + dollars(totalPayCents) + '</p>' +
      (totalTips > 0 ? '<p class="hist-total">' + esc(t('calServerTips')) + ': $' + dollars(dayTips.server) + '</p>' +
        '<p class="hist-total">' + esc(t('calKitchenTips')) + ': $' + dollars(dayTips.pool) + '</p>' +
        '<p class="hist-total">' + esc(t('calTipsTotal')) + ': $' + dollars(totalTips) + '</p>' : '');
  }

  /* ---------- 마감 정산 (별도 모달) ---------- */
  /* 두 번째 서버 선택지: 첫 번째 서버를 제외한 서버 목록 + "없음" */
  function empOptions(list) {
    return list.map(function (e) { return '<option value="' + e.id + '">' + esc(e.name) + '</option>'; }).join('');
  }
  function syncCoEmp2(sel) {
    var first = $('coEmp').value;
    $('coEmp2').innerHTML = '<option value="">' + esc(t('coNone')) + '</option>' +
      empOptions(servers().filter(function (e) { return e.id !== first; }));
    $('coEmp2').value = (sel && sel !== first) ? sel : '';
  }
  /* 정산 차이 표시: ±$2 이내면 '일치' */
  function diffHtml(d) {
    d = d || 0;
    return Math.abs(d) <= 200
      ? '<span class="diff-ok">' + esc(t('coMatch')) + '</span>'
      : '<span class="diff-bad">' + (d > 0 ? '+' : '') + '$' + dollars(d) + '</span>';
  }
  function statTile(k, v) {
    return '<div class="co-stat"><div class="k">' + esc(k) + '</div><div class="v">' + v + '</div></div>';
  }

  function openCloseoutModal() {
    coReturnToToday = false;
    $('coEmp').innerHTML = empOptions(servers());
    syncCoEmp2('');
    $('coDate').value = todayStr();
    $('coTips').value = '';
    setMsg('coMsg');
    resetCloseout();
    fetchPrevCounted($('coDate').value);
    openModal('closeoutModal');
  }

  async function saveCloseoutModal() {
    var empId = $('coEmp').value, date = $('coDate').value;
    var msg = setMsg('coMsg');
    if (!empId || !date) { msg.textContent = t('needAll'); return; }
    if (!coShiftTypeSel) { msg.textContent = t('needShiftType'); return; }
    var tipsCents = Math.round((parseFloat($('coTips').value) || 0) * 100);
    var r = recalcCloseout();
    var row = {
      id: coEditingId || '',
      employee_id: empId,
      employee_id2: $('coEmp2').value || null,
      work_date: date,
      total_sales_cents: parseCents($('coTotalSales').value),
      cash_sales_cents: parseCents($('coCashSales').value),
      opening_cents: r.opening,
      tips_cents: tipsCents,
      counted_cents: r.counted,
      expected_cents: r.expected,
      diff_cents: r.diff,
      purchases_cents: r.purchases,
      purchase_note: ($('coPurchaseNote').value || '').trim() || null,
      withdrawal_cents: r.withdrawals,
      shift_type: coShiftTypeSel
    };
    DENOMS.forEach(function (d) {
      row[d.key] = parseInt($(d.id).value, 10) || 0;
    });
    var okCo = await rpcSafe('staff_upsert_closeout', { p_row: row });
    if (!okCo) { msg.textContent = t('saveFail'); return; }
    msg.textContent = '';
    closeModal('closeoutModal');
    toast(t('toastSaved'));
    if (coReturnToToday) { coReturnToToday = false; openTodayCoModal(); }
  }

  /* ---------- 정산 내역 (직원용 목록·수정, 날짜 선택으로 과거 정산도 수정 가능) ---------- */
  var todayCoSelDate = '';
  async function openTodayCoModal() {
    var d = todayCoSelDate || todayStr();
    todayCoSelDate = d;
    $('todayCoDateInput').value = d;
    openModal('todayCoModal');
    loadTodayCo(d);
  }

  async function loadTodayCo(d) {
    $('todayCoList').innerHTML = '';
    todayCoCache = { rows: (await rpcSafe('staff_day_closeouts', { p_date: d })) || [] };
    renderTodayCloseouts();
  }

  function renderTodayCloseouts() {
    var rows = todayCoCache.rows;
    if (!rows.length) {
      $('todayCoList').innerHTML = '<p class="view-desc">' + esc(t('todayCoEmpty')) + '</p>';
      return;
    }
    var html = '<table class="pay"><tr><th>' + esc(t('thEmployee')) + '</th><th>' + esc(t('coThTotalSales')) +
      '</th><th>' + esc(t('coThCash')) + '</th><th>' + esc(t('coThPurchases')) + '</th><th>' + esc(t('coThTips')) + '</th><th>' +
      esc(t('coThCounted')) + '</th><th>' + esc(t('coThDiff')) + '</th><th></th></tr>';
    rows.forEach(function (r) {
      html += '<tr><td>' + esc((r.employees && r.employees.name) || '?') +
        (r.employees2 ? ' · ' + esc(r.employees2.name) : '') + coTypeTag(r.shift_type) + '</td><td>$' + dollars(r.total_sales_cents) +
        '</td><td>$' + dollars(r.cash_sales_cents) + '</td><td>' +
        (r.purchases_cents ? '$' + dollars(r.purchases_cents) : '–') +
        '</td><td>$' + dollars(r.tips_cents) +
        '</td><td>$' + dollars(r.counted_cents) + '</td><td>' + diffHtml(r.diff_cents) + '</td>' +
        '<td class="row-actions"><button class="btn btn-chip" data-edit-today-co="' + r.id + '">' + esc(t('edit')) +
        '</button></td></tr>';
    });
    html += '</table>';
    $('todayCoList').innerHTML = html;
    $('todayCoList').querySelectorAll('[data-edit-today-co]').forEach(function (b) {
      b.addEventListener('click', function () { editTodayCloseout(b.getAttribute('data-edit-today-co')); });
    });
  }

  /* 정산 입력 폼에 기존 정산 행 채우기 (관리자 수정·오늘의 정산 수정 공용) */
  function fillCloseoutForm(r) {
    var sv = servers();
    var opts = empOptions(sv);
    if (r.employee_id && !sv.some(function (e) { return e.id === r.employee_id; })) {
      opts += '<option value="' + r.employee_id + '">' + esc((r.employees && r.employees.name) || '?') + '</option>';
    }
    $('coEmp').innerHTML = opts;
    $('coEmp').value = r.employee_id || '';
    syncCoEmp2(r.employee_id2 || '');
    $('coDate').value = r.work_date || '';
    $('coTotalSales').value = r.total_sales_cents != null ? (r.total_sales_cents / 100) : '';
    $('coCashSales').value = r.cash_sales_cents != null ? (r.cash_sales_cents / 100) : '';
    $('coPurchases').value = r.purchases_cents ? (r.purchases_cents / 100) : '';
    $('coPurchaseNote').value = r.purchase_note || '';
    $('coTips').value = r.tips_cents != null ? (r.tips_cents / 100) : '';
    DENOMS.forEach(function (d) {
      $(d.id).value = r[d.key] != null ? r[d.key] : '';
    });
    setMsg('coMsg');
    coOpeningFromRecord = r.opening_cents != null ? r.opening_cents : null;
    coEditingId = r.id || null;
    setCoShiftType(r.shift_type || null);
    fetchPrevCounted($('coDate').value);
  }

  function editTodayCloseout(id) {
    var r = (todayCoCache.rows || []).find(function (x) { return x.id === id; });
    if (!r) return;
    fillCloseoutForm(r);
    coReturnToToday = true;
    closeModal('todayCoModal');
    openModal('closeoutModal');
  }

  /* ---------- 마감 정산 (서버 전용) ---------- */
  function resetCloseout() {
    $('coTotalSales').value = '';
    $('coCashSales').value = '';
    $('coPurchases').value = '';
    $('coPurchaseNote').value = '';
    $('coOpening').value = '';
    coOpeningFromRecord = null;
    coEditingId = null;
    setCoShiftType(null);
    coWithdrawCents = 0; coWithdrawItems = [];
    DENOMS.forEach(function (d) { $(d.id).value = ''; });
    coPrevCounted = 0;
    recalcCloseout();
  }

  async function fetchPrevCounted(date) {
    coPrevCounted = 0;
    coWithdrawCents = 0; coWithdrawItems = [];
    /* 같은 날 먼저 저장된 정산이 있으면 그 실사 금액이 기본 시작 캐쉬 (하루 2회 정산 대응, 구버전 RPC로 대체 가능)
       + 그날 오너 인출 합계(예상 금액에서 자동 차감) — 두 조회는 서로 무관하므로 동시에 */
    var prevP = rpc('prev_closeout_counted2', { p_date: date, p_exclude_id: coEditingId || null })
      .catch(function () { return rpcSafe('prev_closeout_counted', { p_date: date }); });
    var got = await Promise.all([prevP, rpcSafe('day_withdrawals', { p_date: date })]);
    coPrevCounted = got[0] || 0;
    /* 시작 캐쉬 기본값: 수정 중인 기록에 저장된 시작 캐쉬가 있으면 그것, 없으면 전날 실사 금액 */
    var oc = coOpeningFromRecord != null ? coOpeningFromRecord : coPrevCounted;
    $('coOpening').value = oc ? (oc / 100) : '';
    var wd = got[1];
    if (wd) { coWithdrawCents = wd.total_cents || 0; coWithdrawItems = wd.items || []; }
    recalcCloseout();
  }

  function recalcCloseout() {
    var counted = 0;
    DENOMS.forEach(function (d) {
      counted += (parseInt($(d.id).value, 10) || 0) * d.cents;
    });
    $('coCounted').textContent = '$' + dollars(counted);
    var totalTips = parseCents($('coTips').value);
    var serverTip = Math.round(totalTips * 0.7);
    if ($('coEmp2').value) {
      var eachTip = Math.round(serverTip / 2);
      $('coServerTipAmt').textContent = '$' + dollars(serverTip) +
        ' (' + t('coEach') + ' $' + dollars(eachTip) + ' × 2)';
    } else {
      $('coServerTipAmt').textContent = '$' + dollars(serverTip);
    }
    var cash = parseCents($('coCashSales').value);
    var opening = parseCents($('coOpening').value);
    var purchases = parseCents($('coPurchases').value);
    var expected = opening + cash - purchases - coWithdrawCents;
    $('coExpected').textContent = '$' + dollars(expected);
    if (coWithdrawCents > 0) {
      $('coWithdrawLine').classList.remove('hidden');
      $('coWithdrawAmt').textContent = '−$' + dollars(coWithdrawCents);
    } else {
      $('coWithdrawLine').classList.add('hidden');
    }
    $('coPrevNote').textContent = t('coPrevNote') + ' $' + dollars(opening) +
      ' + ' + t('coCashSales') + ' $' + dollars(cash) +
      (purchases > 0 ? ' − ' + t('coPurchases') + ' $' + dollars(purchases) : '') +
      (coWithdrawCents > 0 ? ' − ' + t('coWithdraw') + ' $' + dollars(coWithdrawCents) : '');
    var diff = counted - expected;
    var ok = Math.abs(diff) <= 200;
    $('coDiff').textContent = ok ? t('coMatch') : (diff > 0 ? '+' : '') + '$' + dollars(diff);
    $('coDiff').className = ok ? 'diff-ok' : 'diff-bad';
    return { counted: counted, expected: expected, diff: diff, opening: opening, purchases: purchases, withdrawals: coWithdrawCents };
  }

  /* 저장 중 버튼 잠금: 느린 인터넷에서 저장을 두 번 눌러 같은 근무가 두 번 들어가던 문제 (v51, 2026-12-01) */
  var savingShift = false;
  async function saveShift() {
    if (savingShift) return;
    savingShift = true;
    var btn = $('shiftSave');
    btn.disabled = true;
    try { await saveShiftInner(); }
    finally { savingShift = false; btn.disabled = false; }
  }

  async function saveShiftInner() {
    var date = $('shiftDate').value, ci = $('shiftIn').value, co = $('shiftOut').value;
    var msg = setMsg('shiftMsg');
    if (!date || !ci || !co) { msg.textContent = t('needAll'); return; }
    /* 쉬프트 유형(오픈/마감/마감 같이)은 서버만 (v38, 사장님 2026-11-17). 주방은 버튼 숨김·유형 없이 저장 */
    var srvType = currentShiftEmp.role === 'server';
    if (srvType && !shiftTypeSel) { msg.textContent = t('needShiftType'); return; }
    var ciN = normTime24(ci), coN = normTime24(co);
    if (!ciN || !coN) { msg.textContent = t('badTime'); return; }
    var inMs = toMs(date, ciN), outMs = toMs(date, coN);
    if (outMs <= inMs) outMs += 24 * 3600 * 1000; // 다음날 퇴근
    if (inMs > Date.now() + 120000 || outMs > Date.now() + 120000) { msg.textContent = t('futureTime'); return; }
    /* 풀타임(서버): 저녁 시작 시간만 저장 — 부스터 금액은 급여 계산 때 구간으로 산정해 기존 룰에 합산 */
    var isFt = false, eveIso = null;
    if (currentShiftEmp.role === 'server' && $('shiftFulltime').checked) {
      var evN = normTime24($('shiftEveningStart').value);
      if (!evN) { msg.textContent = t('badTime'); return; }
      var evMs = toMs(date, evN);
      if (evMs < inMs || evMs >= outMs) { msg.textContent = t('eveOrder'); return; }
      isFt = true;
      eveIso = new Date(evMs).toISOString();
    }
    /* 수정 모드: 기록 화면에서 본인 기록을 고치는 경우 (PIN 검증 RPC) */
    if (editingShiftId) {
      var editRow = {
        work_date: date,
        clock_in: new Date(inMs).toISOString(),
        clock_out: new Date(outMs).toISOString(),
        is_fulltime: isFt,
        evening_start: eveIso || ''
      };
      if (srvType) editRow.shift_type = shiftTypeSel;
      var okEdit = await rpcSafe('emp_update_shift', {
        p_emp: currentShiftEmp.id, p_pin: verifiedPin || '', p_id: editingShiftId, p_row: editRow
      });
      if (!okEdit) { msg.textContent = t('saveFail'); return; }
      editingShiftId = null;
      msg.textContent = '';
      closeModal('shiftModal');
      toast(t('toastSaved'));
      renderHistory();
      return;
    }
    /* 같은 날 시간이 겹치는 기록이 이미 있으면 한 번 더 확인 (낮/저녁 나눠 적는 경우는 안 겹치므로 그대로 저장) */
    var dup = await supabase.from('shifts').select('clock_in, clock_out')
      .eq('employee_id', currentShiftEmp.id).eq('work_date', date);
    if (!dup.error && dup.data) {
      var hit = dup.data.find(function (x) {
        return new Date(x.clock_in).getTime() < outMs && new Date(x.clock_out).getTime() > inMs;
      });
      if (hit && !confirm(t('dupShift') + '\n' + fmtTime(hit.clock_in) + ' ~ ' + fmtTime(hit.clock_out))) return;
    }
    var res = await supabase.from('shifts').insert({
      employee_id: currentShiftEmp.id,
      work_date: date,
      clock_in: new Date(inMs).toISOString(),
      clock_out: new Date(outMs).toISOString(),
      tips_cents: 0,
      booster_cents: 0,
      holiday_cents: 0,
      is_fulltime: isFt,
      evening_start: eveIso,
      shift_type: srvType ? shiftTypeSel : null
    });
    if (res.error) { msg.textContent = t('saveFail') + res.error.message; return; }
    msg.textContent = '';
    closeModal('shiftModal');
    toast(t('toastSaved'));
    todayWorkedAt = 0;
    renderClock();
    maybeConfirmHours(currentShiftEmp, date);
  }

  /* ---------- 근무시간 확인 (세미먼슬리 1–15 / 16–말일, v42) ----------
     출퇴근 저장 후, 그 기간의 마지막 근무이거나(시간표 기준, 없으면 기간 마지막 2일)
     지난 기간을 아직 확인 안 했으면 기간 근무 목록을 보여주고 맞는지 확인받는다. 급여 계산과는 무관. */
  var hoursConfCache = null;   /* 관리자 급여 화면: { start, end, map: {employee_id: row} } */
  var hoursPending = null;     /* PIN 게이트 뒤 이어서 확인할 { emp, workDate } */
  var hoursCtx = null;         /* 확인 창: { emp, pin, per, totalMin } */

  function addDays(ds, n) { var d = parseResDate(ds); d.setDate(d.getDate() + n); return fmtYMD(d); }
  function periodOf(ds) {
    var p = semiPeriod(parseResDate(ds));
    return { start: fmtYMD(p.start), end: fmtYMD(p.end) };
  }
  function isSemiPeriod(start, end) {
    var p = periodOf(start);
    return p.start === start && p.end === end;
  }
  function firstName(s) { return String(s || '').trim().split(/\s+/)[0].toLowerCase(); }

  /* 이 근무가 기간 안 마지막 예정 근무인가: 시간표(이번 주 일–토)에서 이름(이름 첫 단어)이 하나만 맞고
     기간의 남은 날이 모두 이번 주 안이면 시간표로 판단, 아니면 기간 마지막 2일이면 마지막으로 본다 */
  function isLastScheduledShift(emp, workDate, per) {
    var dayAfter = addDays(workDate, 1);
    if (dayAfter > per.end) return true;
    var fn = firstName(emp.name);
    var match = (schedData && fn) ? schedData.rows.filter(function (r) { return firstName(r.name) === fn; }) : [];
    if (match.length === 1) {
      var now = vancouverNow();
      var weekStart = fmtYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()));
      if (dayAfter >= weekStart && per.end <= addDays(weekStart, 6)) {
        for (var d = dayAfter; d <= per.end; d = addDays(d, 1)) {
          var v = match[0].cells[parseResDate(d).getDay()];
          if (v && !/^x$/i.test(v)) return false;
        }
        return true;
      }
    }
    return workDate >= addDays(per.end, -1);
  }

  async function maybeConfirmHours(emp, workDate) {
    if (!emp || !workDate) return;
    var per = periodOf(workDate);
    if (!schedData) await loadSchedule();
    var last = isLastScheduledShift(emp, workDate, per);
    var pin = verifiedPinEmpId === emp.id ? verifiedPin : null;
    if (!pin) {
      /* PIN 없이는 확인 여부를 알 수 없어서, 마지막 근무이거나 새 기간 첫 3일일 때만 PIN 게이트 한 번 */
      if (!last && workDate > addDays(per.start, 2)) return;
      hoursPending = { emp: emp, workDate: workDate };
      openPinGate(emp, 'hours', !emp.has_pin);
      return;
    }
    runHoursCheck(emp, workDate, pin, last);
  }
  function continueHoursCheck(emp) {
    var p = hoursPending;
    hoursPending = null;
    if (!p || p.emp.id !== emp.id || verifiedPinEmpId !== emp.id) return;
    runHoursCheck(emp, p.workDate, verifiedPin, isLastScheduledShift(emp, p.workDate, periodOf(p.workDate)));
  }
  /* 지난 기간(미확인 + 근무 있음)을 먼저, 아니면 이번 기간(마지막 근무일 때) — 이미 확인했으면 건너뜀 */
  async function runHoursCheck(emp, workDate, pin, last) {
    var per = periodOf(workDate);
    var targets = [periodOf(addDays(per.start, -1))];
    if (last) targets.push(per);
    for (var i = 0; i < targets.length; i++) {
      var tp = targets[i];
      var st = await rpcSafe('emp_period_status', { p_emp: emp.id, p_pin: pin, p_start: tp.start });
      if (st) continue;
      var h = await rpcSafe('emp_history', { p_emp: emp.id, p_pin: pin, p_from: tp.start, p_to: tp.end });
      if (!h) return; /* PIN 불일치 등 */
      var rows = h.mine || [];
      if (!rows.length) continue;
      showHoursModal(emp, pin, tp, rows);
      return;
    }
  }
  function showHoursModal(emp, pin, per, rows) {
    var wd = t('wdays'), totalMin = 0;
    $('hcList').innerHTML = rows.map(function (r) {
      var min = Math.max(0, Math.round((new Date(r.clock_out) - new Date(r.clock_in)) / 60000));
      totalMin += min;
      var d = parseResDate(r.work_date);
      return '<div class="hc-row"><span>' + (d.getMonth() + 1) + '/' + d.getDate() + ' (' + esc(wd[d.getDay()]) + ')</span>' +
        '<span>' + fmtTime(r.clock_in) + ' ~ ' + fmtTime(r.clock_out) + '</span><span class="hist-h">' + payHhmm(min / 60) + '</span></div>';
    }).join('');
    hoursCtx = { emp: emp, pin: pin, per: per, totalMin: totalMin };
    $('hcWho').textContent = emp.name + ' · ' + per.start + ' ~ ' + per.end;
    $('hcTotal').textContent = t('histTotal') + ': ' + payHhmm(totalMin / 60);
    $('hcNote').value = '';
    $('hcBtns').classList.remove('hidden');
    $('hcWrongBox').classList.add('hidden');
    $('hcDone').classList.add('hidden');
    setMsg('hcMsg');
    openModal('hoursModal');
  }
  async function saveHoursConfirm(status) {
    var c = hoursCtx;
    if (!c) return;
    var note = status === 'wrong' ? $('hcNote').value.trim() : '';
    var ok = await rpcSafe('emp_confirm_hours', {
      p_emp: c.emp.id, p_pin: c.pin, p_start: c.per.start, p_end: c.per.end,
      p_status: status, p_note: note, p_total_minutes: c.totalMin
    });
    if (!ok) { setMsg('hcMsg', t('saveFail')); return; }
    hoursCtx = null;
    if (status === 'ok') { closeModal('hoursModal'); toast(t('hcThanks')); return; }
    /* 틀림: 고치는 방법 안내를 창에 남김 */
    $('hcBtns').classList.add('hidden');
    $('hcWrongBox').classList.add('hidden');
    $('hcDone').classList.remove('hidden');
    setMsg('hcMsg', t('hcWrongSaved'), true);
  }

  /* 관리자 급여 표: 직원별 확인 상태 (세미먼슬리 기간을 조회했을 때만) */
  function hoursBadge(empId) {
    if (!hoursConfCache) return '';
    var r = hoursConfCache.map[empId];
    if (!r) return ' <span class="hc-badge" title="' + esc(t('hcNone')) + '">⏳</span>';
    if (r.status === 'ok') return ' <span class="hc-badge" title="' + esc(t('hcOkLabel')) + '">✅</span>';
    var note = t('hcWrongLabel') + (r.note ? ': ' + r.note : '');
    return ' <button type="button" class="hc-badge" data-hc-note="' + esc(note) + '" title="' + esc(note) + '">⚠️</button>';
  }

  /* ---------- 관리자 로그인 (오너: 아이디+비번 / 매니저: 아이디+비번) ---------- */
  async function tryLogin() {
    var user = $('loginUser').value.trim();
    var pw = $('loginPin').value.trim();
    var msg = setMsg('loginMsg');
    var r = await rpcSafe('app_login', { p_username: user, p_password: pw });
    if (r && r.ok) { loginOk(r.role, r.username, r.token); return; }
    if (r && r.pending) { msg.textContent = t('pendingLogin'); return; }
    msg.textContent = t('wrongPw');
    await recordFailedPassword();
    var n = bumpFailCount();
    if (n >= 3) msg.textContent = t('fail3');
  }

  function loginOk(role, username, token) {
    resetFailCount();
    managerAuthed = true;
    managerRole = role;
    mgrToken = token || null;
    sessionStorage.setItem('jimoco_mgr', role);
    if (mgrToken) sessionStorage.setItem('jimoco_mgr_token', mgrToken);
    if (username) sessionStorage.setItem('jimoco_mgr_user', username);
    else sessionStorage.removeItem('jimoco_mgr_user');
    closeModal('loginModal');
    refreshFullEmployees();
    showManager(true);
  }

  /* ---------- 관리자 권한 회원가입 (오너 승인제) ---------- */
  function openSignup() {
    closeModal('loginModal');
    setMsg('signupMsg');
    openModal('signupModal');
  }

  async function doSignup() {
    var user = $('suUser').value.trim();
    var email = $('suEmail').value.trim();
    var pw = $('suPw').value, pw2 = $('suPw2').value;
    var msg = setMsg('signupMsg');
    if (!user) { msg.textContent = t('needUsername'); return; }
    if (!email) { msg.textContent = t('needEmail'); return; }
    if (!validEmail(email)) { msg.textContent = t('badEmail'); return; }
    if (!validManagerPw(pw)) { msg.textContent = t('mgrPwRule'); return; }
    if (pw !== pw2) { msg.textContent = t('pwMismatch'); return; }
    var r = await rpcSafe('signup_manager', { p_username: user, p_email: email, p_password: pw });
    if (!r || !r.ok) {
      msg.textContent = (r && r.dup) ? t('dupUser') : t('saveFail');
      return;
    }
    setMsg(msg, t('signupPending'), true);
    $('suUser').value = ''; $('suEmail').value = ''; $('suPw').value = ''; $('suPw2').value = '';
  }

  /* ---------- 관리자 비밀번호 찾기 (공용 흐름은 위 openResetModal 등) ---------- */
  function openReset() {
    closeModal('loginModal');
    openResetModal('reset');
  }

  function sendResetCode() {
    var user = $('rsUser').value.trim();
    if (!user) { setMsg('resetMsg', t('needUsername')); return; }
    requestResetCode('reset', user, 'noEmail');
  }

  async function doResetPassword() {
    var ok = await completeResetCode('reset', $('rsUser').value.trim(), $('rsCode').value.trim(),
      $('rsPw').value, $('rsPw2').value, validManagerPw, 'mgrPwRule');
    if (!ok) return;
    setMsg('resetMsg', t('resetDone'), true);
    $('resetStep2').classList.add('hidden');
  }

  /* ---------- 새 직원 등록 (본인 입력 → 오너 승인제) ---------- */
  function openEmpReg() {
    setMsg('empRegMsg');
    openModal('empRegModal');
  }

  async function doEmpReg() {
    var name = $('regName').value.trim();
    var phone = $('regPhone').value.trim();
    var email = $('regEmail').value.trim();
    var role = $('regRole').value;
    var pin = $('regPin').value.trim();
    var msg = setMsg('empRegMsg');
    if (!name) { msg.textContent = t('needName'); return; }
    if (!phone) { msg.textContent = t('needPhone'); return; }
    if (email && !validEmail(email)) { msg.textContent = t('badEmail'); return; }
    if (!validPin(pin)) { msg.textContent = t('badPin'); return; }
    var ok = await rpcSafe('register_employee', {
      p_row: { name: name, phone: phone, email: email || null, role: role, pin: pin }
    });
    if (!ok) { msg.textContent = t('saveFail'); return; }
    setMsg(msg, t('empRegDone'), true);
    $('regName').value = ''; $('regPhone').value = ''; $('regEmail').value = ''; $('regPin').value = '';
  }

  /* 직원관리 모달: 승인 대기 목록 (오너 전용) */
  async function renderEmpPending() {
    var box = $('empPendingList');
    if (!box) return;
    box.innerHTML = '';
    var isOwner = managerRole === 'owner';
    var sec = $('empPendingSec');
    var rowsP = allEmployees.filter(function (e) { return e.pending; });
    var label = rowsP.length ? countLabel(rowsP.length) : '';
    if (sec) sec.classList.remove('hidden');
    $('empPendingCount').textContent = label;
    $('empPendingTabCount').textContent = label;
    updateEmpPendingBadge(rowsP.length);
    if (!rowsP.length) {
      box.innerHTML = '<p class="view-desc">' + esc(t('noPendingEmp')) + '</p>';
      return;
    }
    rowsP.forEach(function (e) {
      var row = document.createElement('div');
      row.className = 'staff-pin-row';
      var info = document.createElement('span');
      info.className = 'grow';
      info.innerHTML = esc(e.name) + ' <small class="muted">(' + esc(roleName(e.role)) + ')</small><br>' +
        '<small class="muted">' + esc(e.phone || '') + (e.email ? ' · ' + esc(e.email) : '') + '</small>';
      row.appendChild(info);
      if (isOwner) {
        var okb = document.createElement('button');
        okb.className = 'btn btn-chip';
        okb.textContent = t('approve');
        okb.addEventListener('click', function () { approveEmployee(e); });
        var nob = document.createElement('button');
        nob.className = 'btn btn-chip btn-danger';
        nob.textContent = t('reject');
        nob.addEventListener('click', function () { rejectEmployee(e.id, e.name); });
        row.appendChild(okb); row.appendChild(nob);
      }
      box.appendChild(row);
    });
  }

  function updateEmpPendingBadge(n) {
    var b = $('empPendingBadge');
    if (!b) return;
    b.textContent = n > 0 ? n : '';
    b.classList.toggle('hidden', n <= 0);
  }

  /* 승인: 직원 폼에 불러와서 시급 등 입력 후 저장 시 승인 완료 */
  function approveEmployee(e) {
    resetEmpForm();
    $('empId').value = e.id;
    $('empName').value = e.name || '';
    $('empRole').value = e.role || 'server';
    $('empPhone').value = e.phone || '';
    $('empEmail').value = e.email || '';
    $('empPin').value = '';
    $('empFormTitle').textContent = t('empApproveTitle') + e.name;
    $('empDelete').classList.add('hidden');
    var ab = $('empApprove');
    if (ab) ab.classList.remove('hidden');
    $('empName').focus();
    $('empForm').scrollIntoView();
  }

  async function doApproveEmployee() {
    var id = $('empId').value;
    if (!id) return;
    var row = readEmpForm();
    if (!row) return;
    row.active = true;
    row.pending = false;
    var r = await mgrRpcSafe('admin_save_employee', { p_id: id, p_row: row });
    if (!r || !r.ok) { $('empMsg').textContent = t('saveFail'); return; }
    await reloadEmployees();
    renderClock();
    renderEmpList();
    renderEmpPending();
    resetEmpForm();
    var ab = $('empApprove');
    if (ab) ab.classList.add('hidden');
    toast(t('approved'));
  }

  async function rejectEmployee(id, name) {
    if (!confirm(t('confirmDelEmp') + '\n' + name)) return;
    var ok = await mgrRpcSafe('admin_delete_employee', { p_id: id });
    if (!ok) { toast(t('delFail')); return; }
    await reloadEmployees();
    renderEmpPending();
    toast(t('toastDeleted'));
  }

  /* ---------- 첫 화면 잠금 ---------- */
  async function tryUnlock() {
    var pw = $('screenPw').value.trim();
    var msg = setMsg('screenMsg');
    var ok = await rpcSafe('check_screen_password', { p_pw: pw });
    if (ok) {
      await unlockScreen();
      return;
    }
    msg.textContent = t('wrongPw');
    await recordFailedPassword();
    var n = bumpFailCount();
    if (n >= 3) msg.textContent = t('fail3');
  }

  /* ---------- 보안: 비밀번호 실패 기록 ---------- */
  function getFailCount() {
    return parseInt(localStorage.getItem('jimoco_fail_count') || '0', 10) || 0;
  }
  function bumpFailCount() {
    var n = getFailCount() + 1;
    try { localStorage.setItem('jimoco_fail_count', String(n)); } catch (e) {}
    return n;
  }
  function resetFailCount() {
    try { localStorage.removeItem('jimoco_fail_count'); } catch (e) {}
  }

  async function getIp() {
    if (ipCache) return ipCache;
    try {
      var r = await fetch('https://api.ipify.org?format=json');
      var j = await r.json();
      ipCache = j.ip || 'unknown';
    } catch (e) { ipCache = 'unknown'; }
    return ipCache;
  }

  async function recordFailedPassword() {
    try {
      var ip = await getIp();
      await supabase.from('security_events').insert({
        event_type: 'failed_password',
        ip: ip,
        user_agent: navigator.userAgent || null
      });
    } catch (e) { /* security_events 테이블이 없어도 앱이 멈추지 않음 */ }
  }

  /* ---------- 직원 관리 ---------- */
  function needsInfo(e) {
    return !(e.email && e.phone && e.address && e.sin && e.birthday);
  }

  function openEmpModal() {
    resetEmpForm();
    /* 매니저 직급은 직원 PIN(비밀번호)란 숨김 */
    var pinRow = $('empPinRow');
    if (pinRow) pinRow.style.display = (managerRole === 'owner') ? '' : 'none';
    renderEmpList();
    renderEmpPending();
    openModal('empModal');
  }

  function resetEmpForm() {
    $('empForm').reset();
    $('empId').value = '';
    $('empFormTitle').textContent = t('empFormNew');
    $('empDelete').classList.add('hidden');
    var ab = $('empApprove');
    if (ab) ab.classList.add('hidden');
    $('empMsg').textContent = '';
  }

  function empCard(e) {
    var initial = (e.name || '?').trim().charAt(0).toUpperCase();
    var need = needsInfo(e) ? '<div class="emp-need-info">' + esc(t('needInfo')) + '</div>' : '';
    return '<div class="emp-card" data-id="' + e.id + '">' +
      '<span class="avatar">' + esc(initial) + '</span>' +
      '<span class="grow"><span class="emp-primary-line">' + esc(e.name) + '</span>' + need + '</span>' +
      '<button type="button" class="btn btn-chip emp-edit-btn" data-edit-emp="' + e.id + '">' +
      esc(t('edit')) + '</button>' +
      '</div>';
  }

  function renderEmpList() {
    var kt = kitchen(), sv = servers();
    $('mKitchenCount').textContent = countLabel(kt.length);
    $('mServerCount').textContent = countLabel(sv.length);
    $('mKitchenList').innerHTML = kt.map(empCard).join('') || '<p class="view-desc">' + esc(t('none')) + '</p>';
    $('mServerList').innerHTML = sv.map(empCard).join('') || '<p class="view-desc">' + esc(t('none')) + '</p>';
    renderEmpInfo();
  }

  /* 직원 정보 목록 (오너 전용): 전체 정보를 표로 정리 + CSV 내보내기 */
  function empInfoRows() {
    return employees.filter(function (e) { return !e.pending; }).sort(function (a, b) {
      var ra = a.role === 'server' ? 1 : 0, rb = b.role === 'server' ? 1 : 0;
      return ra - rb || String(a.name).localeCompare(String(b.name));
    });
  }
  function empInfoCells(e) {
    return [e.name, e.role === 'server' ? t('servers') : t('kitchen'),
      e.hourly_rate_cents != null ? (e.hourly_rate_cents / 100).toFixed(2) : '',
      e.phone || '', e.email || '', e.address || '', e.sin || '',
      e.birthday || '', e.first_shift_date || ''];
  }
  function renderEmpInfo() {
    var sec = $('empInfoSec');
    if (!sec) return;
    if (managerRole !== 'owner') { sec.classList.add('hidden'); return; }
    sec.classList.remove('hidden');
    var list = empInfoRows();
    $('empInfoCount').textContent = countLabel(list.length);
    var heads = [t('thEmployee'), t('thRole'), t('hourlyRate'), t('phone'), t('email'), t('address'), t('sin'), t('birthday'), t('firstShift')];
    var html = '<tr>' + heads.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>';
    html += list.map(function (e) {
      return '<tr>' + empInfoCells(e).map(function (v, i) {
        return '<td>' + (v ? esc(v) : '–') + '</td>';
      }).join('') + '</tr>';
    }).join('');
    $('empInfoTable').innerHTML = html;
  }
  function exportEmpCsv() {
    if (managerRole !== 'owner') return;
    var heads = [t('thEmployee'), t('thRole'), t('hourlyRate'), t('phone'), t('email'), t('address'), t('sin'), t('birthday'), t('firstShift')];
    var lines = [heads.map(csvCell).join(',')];
    empInfoRows().forEach(function (e) { lines.push(empInfoCells(e).map(csvCell).join(',')); });
    downloadCsv('jimoco-employees-' + todayStr() + '.csv', lines);
  }

  function fillEmpForm(e) {
    $('empId').value = e.id;
    $('empName').value = e.name || '';
    $('empRole').value = e.role || 'server';
    $('empRate').value = e.hourly_rate_cents != null ? (e.hourly_rate_cents / 100).toFixed(2) : '';
    $('empPin').value = '';
    $('empEmail').value = e.email || '';
    $('empPhone').value = e.phone || '';
    $('empAddress').value = e.address || '';
    $('empSin').value = e.sin || '';
    $('empBirthday').value = e.birthday || '';
    $('empFirstShift').value = e.first_shift_date || '';
    $('empFormTitle').textContent = t('empFormEdit') + e.name;
    $('empDelete').classList.remove('hidden');
    $('empMsg').textContent = '';
    $('empName').focus();
  }

  function val(id) { var v = $(id).value.trim(); return v === '' ? null : v; }

  /* 직원 폼 → 저장용 행 (새로 추가·수정·승인 공용). 입력 오류면 #empMsg에 표시하고 null */
  function readEmpForm() {
    var msg = setMsg('empMsg');
    var name = val('empName');
    if (!name) { msg.textContent = t('needName'); return null; }
    var rate = parseFloat($('empRate').value);
    var pin = $('empPin').value.trim();
    if (pin && !validPin(pin)) { msg.textContent = t('badPin'); return null; }
    var row = {
      name: name,
      role: $('empRole').value,
      hourly_rate_cents: isNaN(rate) ? null : Math.round(rate * 100),
      email: val('empEmail'),
      phone: val('empPhone'),
      address: val('empAddress'),
      sin: val('empSin'),
      birthday: val('empBirthday'),
      first_shift_date: val('empFirstShift')
    };
    if (pin) row.pin = pin;
    return row;
  }

  async function saveEmployee(ev) {
    ev.preventDefault();
    var row = readEmpForm();
    if (!row) return;
    var r = await mgrRpcSafe('admin_save_employee', { p_id: $('empId').value || null, p_row: row });
    if (!r || !r.ok) { $('empMsg').textContent = t('saveFail'); return; }
    await reloadEmployees();
    renderClock();
    renderEmpList();
    resetEmpForm();
    toast(t('toastSaved'));
  }

  async function deleteEmployee() {
    var id = $('empId').value;
    if (!id) return;
    if (!confirm(t('confirmDelEmp'))) return;
    var ok = await mgrRpcSafe('admin_delete_employee', { p_id: id });
    if (!ok) { $('empMsg').textContent = t('delFail'); return; }
    await reloadEmployees();
    renderClock();
    renderEmpList();
    resetEmpForm();
    toast(t('toastDeleted'));
  }

  /* ---------- 급여 ---------- */
  function setPeriod(type) {
    document.querySelectorAll('[data-period]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.period === type);
    });
    var now = vancouverNow(), start, end;
    if (type === 'week') {
      var diff = (now.getDay() + 6) % 7;
      start = new Date(now); start.setDate(now.getDate() - diff);
      end = new Date(start); end.setDate(start.getDate() + 6);
    } else if (type === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    } else {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      end = new Date(now.getFullYear(), now.getMonth(), 0);
    }
    $('payStart').value = fmtYMD(start);
    $('payEnd').value = fmtYMD(end);
    loadPayroll();
  }

  async function loadPayroll() {
    var start = $('payStart').value, end = $('payEnd').value;
    if (!start || !end) { toast(t('toastPickPeriod')); return; }
    if (!mgrToken) {
      payrollCache = { shifts: [], closeouts: [], start: start, end: end, computed: null };
      return;
    }
    var rows, cos;
    try {
      var both = await Promise.all([
        mgrRpc('admin_shifts', { p_from: start, p_to: end }),
        mgrRpc('admin_closeouts', { p_from: start, p_to: end })
      ]);
      rows = both[0]; cos = both[1];
    } catch (e) { toast(t('toastPayrollFail')); return; }
    payrollCache = { shifts: rows || [], closeouts: cos || [], start: start, end: end, computed: null };
    tipTotalCents = null; tipAppCents = 0;
    payrollCache.computed = computePayroll(payrollCache.shifts, payrollCache.closeouts);
    /* 세미먼슬리 기간(1–15 / 16–말일)을 정확히 조회했으면 직원 근무시간 확인 상태도 가져옴 */
    hoursConfCache = null;
    if (isSemiPeriod(start, end)) {
      var hc = await mgrRpcSafe('admin_hours_confirmations', { p_start: start });
      if (hc && payrollCache.start === start) {
        var map = {};
        hc.forEach(function (r) { map[r.employee_id] = r; });
        hoursConfCache = { start: start, end: end, map: map };
      }
    }
    renderPayroll();
  }

  /* ---------- BC 스탯 홀리데이 (전 직원 1.5배) ---------- */
  function fmtD(y, m, d) { return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d; }
  function nthWeekday(y, m, wd, n) { /* wd: 1=월요일 · 그 달 n번째 wd의 날짜(일) */
    var first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return 1 + ((wd - first + 7) % 7) + (n - 1) * 7;
  }
  function easterSunday(y) { /* 부활절 일요일 [월, 일] */
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, mm = Math.floor((a + 11 * h + 22 * l) / 451);
    return [Math.floor((h + l - 7 * mm + 114) / 31), ((h + l - 7 * mm + 114) % 31) + 1];
  }
  function statHolidaySet(year) {
    var s = {};
    function add(m, d) { s[fmtD(year, m, d)] = true; }
    add(1, 1);                                    /* 신정 */
    add(2, nthWeekday(year, 2, 1, 3));            /* Family Day: 2월 셋째 월요일 */
    var es = easterSunday(year);                  /* Good Friday: 부활절 이틀 전 */
    var gf = new Date(Date.UTC(year, es[0] - 1, es[1])); gf.setUTCDate(gf.getUTCDate() - 2);
    s[fmtD(gf.getUTCFullYear(), gf.getUTCMonth() + 1, gf.getUTCDate())] = true;
    var may24 = new Date(Date.UTC(year, 4, 24));  /* Victoria Day: 5월 24일 이전 마지막 월요일 */
    add(5, 24 - ((may24.getUTCDay() + 6) % 7));
    add(7, 1);                                    /* Canada Day */
    add(8, nthWeekday(year, 8, 1, 1));            /* BC Day: 8월 첫째 월요일 */
    add(9, nthWeekday(year, 9, 1, 1));            /* Labour Day: 9월 첫째 월요일 */
    add(9, 30);                                   /* 진실과 화해의 날 */
    add(10, nthWeekday(year, 10, 1, 2));          /* 추수감사절: 10월 둘째 월요일 */
    add(11, 11);                                  /* Remembrance Day */
    add(12, 25);                                  /* 크리스마스 */
    return s;
  }
  var _statSets = {};
  function isStatHoliday(dateStr) {
    if (!dateStr) return false;
    var y = +dateStr.slice(0, 4);
    if (!_statSets[y]) _statSets[y] = statHolidaySet(y);
    return !!_statSets[y][dateStr];
  }

  /* ---------- 부스터 판정 (Jo 룰, 2026-10-20 최종) ----------
     기존 룰 유지 + 풀타임 부스터 추가 (합산):
     (a) 월–목 16:00 이후 시작 + 그날 서버 중 마지막 퇴근 + 20:30 이후 퇴근 (혼자 마감)
     (b) 본인 마감 정산 1인당 매출 $800 이상 (2명이 같이 마감하면 매출을 반으로 나눠 각자 판정)
     → (a)/(b) 중 하나라도 해당하면 그날 임금 소계 ×10%. 해당 없으면 저장된 수동 부스터.
     (c) 풀타임 부스터 (추가): 근무 입력에서 풀타임 체크 + 저녁 시작 시간을 넣으면
         저녁 시작~퇴근 구간 임금 ×10% 를 위에 더한다.
     (Jay Kim 2026-11-18: 보너스는 임금 소계의 10%, ×1.04 없음. 베케이션페이는 회계사가 따로 계산하므로 앱에서 계산 안 함)
     스탯 홀리데이에는 부스터 전부 미적용 (1.5배로 대체, 중복 금지). 오너 본인은 대상 아님. */
  function isServerFloorShift(s) {
    var emp = s.employees;
    if (!emp || emp.role !== 'server') return false;
    /* 오너의 주방 근무(팁 없는 근무)는 서버 근무로 치지 않음 */
    if (emp.name === 'jun sik kim' && !(s.tips_cents > 0)) return false;
    return true;
  }
  function boosterApplies(s, dayShifts, closeouts) {
    if (!isServerFloorShift(s)) return false;
    if (s.employees.name === 'jun sik kim') return false; /* 오너 본인은 부스터 대상 아님 */
    if (isStatHoliday(s.work_date)) return false;
    /* (b) 매출 룰: 요일 무관, 1인당 마감 매출 $800 이상 (공동 마감은 반씩) */
    var cos = closeouts || [];
    for (var i = 0; i < cos.length; i++) {
      var c = cos[i];
      if (c.work_date !== s.work_date) continue;
      var shared = c.employee_id2 && c.employee_id2 !== c.employee_id;
      if (c.employee_id !== s.employee_id && !(shared && c.employee_id2 === s.employee_id)) continue;
      var perPerson = (c.total_sales_cents || 0) / (shared ? 2 : 1);
      if (perPerson >= 80000) return true;
    }
    /* (a) 월–목 저녁 혼자 마감 룰 (기기 시간대와 무관하게 밴쿠버 시각으로 판정) */
    var dow = new Date(s.work_date + 'T12:00:00').getDay();
    if (dow < 1 || dow > 4) return false;
    var co = new Date(s.clock_out);
    var ciV = vanShift(new Date(s.clock_in)), coV = vanShift(co);
    var inMin = ciV.getUTCHours() * 60 + ciV.getUTCMinutes();
    var outMin = coV.getUTCHours() * 60 + coV.getUTCMinutes();
    if (outMin <= inMin) outMin += 1440;
    if (inMin < 960) return false;   /* 16:00 이전 시작 제외 */
    if (outMin < 1230) return false; /* 20:30 이전 퇴근 제외 */
    var ds = dayShifts || [];
    for (var j = 0; j < ds.length; j++) {
      var o = ds[j];
      if (o.id === s.id || o.work_date !== s.work_date) continue;
      if (!isServerFloorShift(o)) continue;
      if (new Date(o.clock_out) > co) return false; /* 더 늦게 퇴근한 서버가 있으면 제외 */
    }
    return true;
  }
  function segmentBoosterCents(rateCents, eveningStartIso, clockOutIso) {
    var h = (new Date(clockOutIso) - new Date(eveningStartIso)) / 3600000;
    if (!(h > 0)) return 0;
    return Math.round(h * (rateCents || 0) * 0.10);
  }
  function fulltimeBoosterCents(s) {
    if (!s.is_fulltime || !s.evening_start || !s.employees) return 0;
    if (s.employees.name === 'jun sik kim') return 0; /* 오너 제외 */
    return segmentBoosterCents(s.employees.hourly_rate_cents, s.evening_start, s.clock_out);
  }
  function effectiveBoosterCents(s, dayShifts, closeouts) {
    if (isStatHoliday(s.work_date)) return 0;
    /* 풀타임(저녁 시작 입력) 근무는 저녁 구간 10%만 — 중복 없음 (Jay Kim 2026-11-19, 11/9 시트 기준) */
    if (s.is_fulltime && s.evening_start) return fulltimeBoosterCents(s);
    var base;
    if (s.employees && s.employees.role === 'server' &&
        boosterApplies(s, dayShifts, closeouts)) {
      var h = (new Date(s.clock_out) - new Date(s.clock_in)) / 3600000;
      if (h < 0) h = 0;
      base = Math.round(h * (s.employees.hourly_rate_cents || 0) * 0.10);
    } else {
      base = s.booster_cents || 0;
    }
    return base;
  }

  function computePayroll(shifts, closeouts) {
    var per = {}, serverTips = 0, kitchenHours = 0;
    /* 직원별·날짜별 팁: 근무 기록 팁 우선, 없는 날은 마감 정산에서 서버가 입력한 팁을 쓴다
       (Jo 룰 2026-10-20: 마감정산 팁으로 총팁·주방팁 계산; 이중 계산 방지) */
    var tipByKey = {}, tipUsed = {};
    shifts.forEach(function (s) {
      if (s.tips_cents) {
        var kk = s.employee_id + '|' + s.work_date;
        tipByKey[kk] = (tipByKey[kk] || 0) + s.tips_cents;
      }
    });
    /* 마감 정산 팁은 정산끼리 먼저 합산 (하루 2회 정산 대응), 근무 기록 팁이 없는 직원·날짜에만 적용 */
    var coTipByKey = {};
    (closeouts || []).forEach(function (c) {
      if (!c.tips_cents) return;
      /* 두 번째 서버가 있으면 정산 팁을 반반 분배 (Jay Kim 2026-10-23) */
      var targets = (c.employee_id2 && c.employee_id2 !== c.employee_id)
        ? [c.employee_id, c.employee_id2] : [c.employee_id];
      var half = Math.round(c.tips_cents / 2);
      targets.forEach(function (eid, i) {
        var kk = eid + '|' + c.work_date;
        coTipByKey[kk] = (coTipByKey[kk] || 0) + (targets.length === 2 ? (i === 0 ? c.tips_cents - half : half) : c.tips_cents);
      });
    });
    Object.keys(coTipByKey).forEach(function (kk) {
      if (!tipByKey[kk]) tipByKey[kk] = coTipByKey[kk];
    });
    shifts.forEach(function (s) {
      var emp = s.employees;
      if (!emp) return;
      var h = (new Date(s.clock_out) - new Date(s.clock_in)) / 3600000;
      if (h < 0) h = 0;
      if (!per[emp.id]) {
        per[emp.id] = { id: emp.id, name: emp.name, role: emp.role,
          rate: emp.hourly_rate_cents || 0, hours: 0, tips: 0, wage: 0, kshare: 0, kh: 0,
          booster: 0, holiday: 0, vacation: 0, total: 0 };
      }
      var tkey = s.employee_id + '|' + s.work_date;
      var sTips = tipUsed[tkey] ? 0 : (tipByKey[tkey] || 0);
      tipUsed[tkey] = true;
      per[emp.id].hours += h;
      per[emp.id].tips += sTips;
      per[emp.id].booster += effectiveBoosterCents(s, shifts, closeouts);
      /* 스탯 홀리데이 근무는 전 직원 1.5배: 추가 0.5배를 홀리데이 항목으로 자동 계산 (기존 수동 입력값 대체) */
      if (isStatHoliday(s.work_date)) per[emp.id].holiday += Math.round(h * (emp.hourly_rate_cents || 0) * 0.5);
      else per[emp.id].holiday += s.holiday_cents || 0;
      if (emp.role === 'server') serverTips += sTips;
      /* 주방 풀 분배용 시간: 주방 근무만 (Jo 룰 2026-10-20: 서버 근무는 주방팁 대상 아님 — 오너도 주방 기록 근무로만) */
      if (emp.role !== 'server') per[emp.id].kh += h;
    });
    var totalTips = (tipTotalCents != null) ? tipTotalCents : serverTips;
    var appTips = tipAppCents || 0;
    var base = Math.max(0, totalTips - appTips);
    /* 마감 팁 = 전체 팁: 서버는 본인 팁의 70%, 주방 풀 = 전체의 30% (Jay Kim 2026-11-19, 시트 방식)
       예전 '서버 100% + 주방 ÷7×3 추가'는 과지급이었음 */
    var serverShare = 0;
    Object.keys(per).forEach(function (k) {
      if (per[k].role === 'server') { per[k].tips = Math.round(per[k].tips * PAY_SERVER_TIP_SHARE); serverShare += per[k].tips; }
    });
    /* 직접 입력이 없으면 주방 = 전체 − 서버 몫 (센트 반올림 차이 없이 합계가 정확히 맞게) */
    var pool = (tipTotalCents == null && !appTips) ? Math.max(0, totalTips - serverShare)
      : Math.round(base * (1 - PAY_SERVER_TIP_SHARE));
    var kitchenHours = 0;
    Object.keys(per).forEach(function (k) { kitchenHours += per[k].kh || 0; });
    var klist = Object.keys(per).map(function (k) { return per[k]; })
      .filter(function (p) { return (p.kh || 0) > 0; });
    var assigned = 0;
    klist.forEach(function (p, i) {
      if (kitchenHours > 0) {
        p.kshare = (i === klist.length - 1)
          ? pool - assigned
          : Math.round(pool * p.kh / kitchenHours);
        assigned += p.kshare;
      }
    });
    Object.keys(per).forEach(function (k) {
      var p = per[k];
      p.wage = Math.round(p.hours * p.rate);
      p.vacation = 0; /* 베케이션페이는 회계사가 계산 (Jay Kim 2026-11-18) */
      p.total = p.wage + p.vacation + p.booster + p.holiday + p.tips + p.kshare;
    });
    return { rows: Object.keys(per).map(function (k) { return per[k]; }),
      serverTips: serverTips, pool: pool,
      totalTips: totalTips, appTips: appTips, base: base };
  }

  function renderPoolCalc(c) {
    var el = $('tipCalcLines');
    if (!el) return;
    var html =
      esc(t('poolServerTips')) + ': $' + dollars(c.totalTips) +
      (c.appTips > 0 ? ' − $' + dollars(c.appTips) + ' = <strong>$' + dollars(c.base) + '</strong>' : '') + '<br>' +
      esc(t('poolKitchenFormula')) + ': <strong>$' + dollars(c.pool) + '</strong> ' + esc(t('tipPoolNote')) + '<br>' +
      esc(t('poolGrandTotal')) + ': <strong>$' + dollars(c.base) + '</strong>';
    el.innerHTML = html;
  }

  function onTipInput() {
    var tv = parseFloat($('tipTotalInput').value);
    var av = parseFloat($('tipAppInput').value);
    tipTotalCents = (!isNaN(tv) && tv > 0) ? Math.round(tv * 100) : 0;
    tipAppCents = (!isNaN(av) && av > 0) ? Math.round(av * 100) : 0;
    recomputeTips();
  }

  function recomputeTips() {
    payrollCache.computed = computePayroll(payrollCache.shifts, payrollCache.closeouts);
    renderPoolCalc(payrollCache.computed);
    renderTipTable(payrollCache.computed);
  }

  /* 오너 본인 급여 행은 오너 세션에서만 표시 (관리자 계정에는 숨김) */
  function hideOwnerRow(p) {
    return managerRole === 'owner' || p.name !== 'jun sik kim';
  }

  function renderTipTable(c) {
    // 팁 테이블: 서버(본인 팁) 위 / 주방(풀 분배) 아래 — Jo 시트 방식
    var showServer = payrollRoleFilter === 'all' || payrollRoleFilter === 'server';
    var showKitchen = payrollRoleFilter === 'all' || payrollRoleFilter === 'kitchen';
    var th = '<table class="pay"><tr><th>' + esc(t('thEmployee')) + '</th><th>' + esc(t('thRole')) +
      '</th><th>' + esc(t('thTips')) + '</th><th>' + esc(t('thKShare')) +
      '</th><th>' + esc(t('thTotal')) + '</th></tr>';
    function trow(name, role, tips, kshare) {
      return '<tr><td>' + esc(name) + '</td><td>' + esc(role) + '</td>' +
        '<td>$' + dollars(tips) + '</td><td>$' + dollars(kshare) + '</td>' +
        '<td><strong>$' + dollars(tips + kshare) + '</strong></td></tr>';
    }
    function sectionRow(label) {
      return '<tr class="tip-section"><td colspan="5">' + esc(label) + '</td></tr>';
    }
    var gT = 0, gK = 0;
    if (showServer) {
      th += sectionRow(t('servers'));
      var st = 0;
      c.rows.filter(function (p) { return p.role === 'server' && hideOwnerRow(p); })
        .sort(function (a, b) { return b.tips - a.tips; })
        .forEach(function (p) { st += p.tips; th += trow(p.name, roleName(p.role), p.tips, 0); });
      gT += st;
      th += '<tr class="total"><td>' + esc(t('calServerTips')) + '</td><td></td>' +
        '<td>$' + dollars(st) + '</td><td></td><td>$' + dollars(st) + '</td></tr>';
    }
    if (showKitchen) {
      th += sectionRow(t('kitchen'));
      var kt = 0;
      c.rows.filter(function (p) { return p.role !== 'server' && hideOwnerRow(p); })
        .sort(function (a, b) { return b.kshare - a.kshare; })
        .forEach(function (p) { kt += p.kshare; th += trow(p.name, roleName(p.role), 0, p.kshare); });
      /* 오너의 서버 기록에 쌓인 주방 몫만 별도 행으로 (주방 기록 행은 위 목록에 이미 표시 — 이중 계산 방지) */
      var owner = c.rows.filter(function (p) { return p.name === 'jun sik kim' && p.role === 'server'; })[0];
      if (owner && owner.kshare > 0 && hideOwnerRow(owner)) {
        kt += owner.kshare;
        th += trow(owner.name, roleName('kitchen'), 0, owner.kshare);
      }
      gK += kt;
      th += '<tr class="total"><td>' + esc(t('calKitchenTips')) + '</td><td></td>' +
        '<td></td><td>$' + dollars(kt) + '</td><td>$' + dollars(kt) + '</td></tr>';
    }
    th += '<tr class="total"><td>' + esc(t('total')) + '</td><td></td>' +
      '<td>$' + dollars(gT) + '</td>' +
      '<td>$' + dollars(gK) + '</td><td>$' + dollars(gT + gK) + '</td></tr></table>';
    $('tipTable').innerHTML = th;
  }

  function renderPayroll() {
    var c = payrollCache.computed;
    if (!c) return;
    /* 팁 풀: 서버 팁 합계 기준, 주방 풀 = 서버팁 ÷7×3 (Jo 시트 방식) */
    $('tipPoolBox').innerHTML =
      '<strong>' + esc(t('tipPoolTitle')) + '</strong>' +
      '<div class="tip-inputs">' +
      '<label>' + esc(t('tipPoolTotalTips')) +
      ' <input type="number" id="tipTotalInput" min="0" step="0.01" value="' + (c.totalTips / 100).toFixed(2) + '"></label>' +
      '<label>' + esc(t('tipPoolAppTips')) +
      ' <input type="number" id="tipAppInput" min="0" step="0.01" value="' + (c.appTips / 100).toFixed(2) + '"></label>' +
      '</div><div id="tipCalcLines"></div>';
    renderPoolCalc(c);
    $('tipTotalInput').addEventListener('input', onTipInput);
    $('tipAppInput').addEventListener('input', onTipInput);
    // 월급 테이블 (임금 + 휴가수당 + 보너스)
    var wrows = c.rows.filter(function (p) {
      return (payrollRoleFilter === 'all' || p.role === payrollRoleFilter) && hideOwnerRow(p);
    }).sort(function (a, b) { return b.wage - a.wage; });
    var bonusCols = showBonusDetail
      ? '<th>' + esc(t('thBooster')) + '</th><th>' + esc(t('thHoliday')) + '</th><th>' + esc(t('thBonus')) + '</th>'
      : '';
    var wh = '<table class="pay"><tr><th>' + esc(t('thEmployee')) + '</th><th>' + esc(t('thRole')) +
      '</th><th>' + esc(t('thHours')) + '</th><th>' + esc(t('thRate')) + '</th>' +
      '<th>' + esc(t('thWage')) + '</th>' + bonusCols +
      '<th>' + esc(t('thTotal')) + '</th></tr>';
    var tH = 0, tW = 0, tV = 0, tB = 0, tHl = 0, tBn = 0, tWT = 0;
    wrows.forEach(function (p) {
      var bTot = p.booster + p.holiday;
      var wTot = p.wage + p.vacation + bTot;
      tH += p.hours; tW += p.wage; tV += p.vacation; tB += p.booster; tHl += p.holiday; tBn += bTot; tWT += wTot;
      var bonusCells = showBonusDetail
        ? '<td>$' + dollars(p.booster) + '</td><td>$' + dollars(p.holiday) + '</td><td>$' + dollars(bTot) + '</td>'
        : '';
      wh += '<tr><td>' + esc(p.name) + hoursBadge(p.id) + '</td><td>' + esc(roleName(p.role)) + '</td>' +
        '<td>' + p.hours.toFixed(2) + '</td><td>$' + dollars(p.rate) + '</td>' +
        '<td>$' + dollars(p.wage) + '</td>' + bonusCells +
        '<td><strong>$' + dollars(wTot) + '</strong></td></tr>';
    });
    var bonusTotalCells = showBonusDetail
      ? '<td>$' + dollars(tB) + '</td><td>$' + dollars(tHl) + '</td><td>$' + dollars(tBn) + '</td>'
      : '';
    wh += '<tr class="total"><td>' + esc(t('total')) + '</td><td></td><td>' + tH.toFixed(2) + '</td><td></td>' +
      '<td>$' + dollars(tW) + '</td>' + bonusTotalCells +
      '<td>$' + dollars(tWT) + '</td></tr></table>';
    $('wageTable').innerHTML = wh;
    renderTipTable(c);

    /* 날짜별로 묶어서 보여줌: 같은 날 일한 직원을 한눈에 (v52, 2026-12-02 사장 요청) */
    var byDate = {};
    payrollCache.shifts.forEach(function (s) { (byDate[s.work_date] = byDate[s.work_date] || []).push(s); });
    var wdKo = ['일', '월', '화', '수', '목', '금', '토'], wdEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    $('shiftList').innerHTML = Object.keys(byDate).sort().map(function (d) {
      var list = byDate[d].slice().sort(function (a, b) {
        var ka = (a.employees || {}).role === 'kitchen' ? 0 : 1, kb = (b.employees || {}).role === 'kitchen' ? 0 : 1;
        return ka - kb || String(a.clock_in).localeCompare(String(b.clock_in));
      });
      var nK = list.filter(function (s) { return (s.employees || {}).role === 'kitchen'; }).length;
      var hrs = list.reduce(function (sum, s) {
        return sum + (s.clock_out ? (new Date(s.clock_out) - new Date(s.clock_in)) / 3600000 : 0);
      }, 0);
      var wd = new Date(d + 'T12:00:00Z').getUTCDay();
      var head = '<div class="shift-day-head"><span class="grow">' + esc(d.slice(5).replace('-', '/')) + ' (' +
        (lang === 'ko' ? wdKo[wd] : wdEn[wd]) + ')</span><span>' +
        (lang === 'ko' ? '주방 ' + nK + ' · 홀 ' + (list.length - nK) : 'Kitchen ' + nK + ' · Server ' + (list.length - nK)) +
        ' · ' + hrs.toFixed(2) + 'h</span></div>';
      return '<div class="shift-day">' + head + list.map(function (s) {
        var emp = s.employees || {};
        return '<div class="shift-row"><span class="grow"><strong>' + esc(emp.name || '?') + '</strong> ' +
          fmtTime(s.clock_in) + '–' + fmtTime(s.clock_out) +
          (s.shift_type ? ' · ' + esc(shiftTypeLabel(s.shift_type)) : '') +
          (s.tips_cents ? ' · ' + esc(t('tipsWord')) + ' $' + dollars(s.tips_cents) : '') + '</span>' +
          '<button class="btn btn-chip" data-shift="' + s.id + '">' + esc(t('edit')) + '</button></div>';
      }).join('') + '</div>';
    }).join('') || '<p class="view-desc">' + esc(t('noShifts')) + '</p>';
    document.querySelectorAll('[data-shift]').forEach(function (b) {
      b.addEventListener('click', function () { openEditShift(b.dataset.shift); });
    });
  }

  var editShiftCur = null;
  var editShiftTypeSel = null;
  function setEditShiftType(v) { editShiftTypeSel = pickShiftType('data-edit-shift-type', v); }
  function openEditShift(id) {
    var s = payrollCache.shifts.find(function (x) { return x.id === id; });
    if (!s) return;
    editShiftCur = s;
    setEditShiftType(s.shift_type || null);
    $('editShiftId').value = s.id;
    $('editShiftDate').value = s.work_date;
    $('editShiftIn').value = fmtTime(s.clock_in);
    $('editShiftOut').value = fmtTime(s.clock_out);
    $('editShiftTips').value = s.tips_cents ? (s.tips_cents / 100).toFixed(2) : '';
    var isSrv = !!(s.employees && s.employees.role === 'server');
    $('editFulltimeRow').classList.toggle('hidden', !isSrv);
    $('editShiftTypeRow').classList.toggle('hidden', !isSrv);
    $('editFulltime').checked = !!s.is_fulltime;
    $('editEveningStart').value = s.evening_start ? fmtTime(s.evening_start) : '';
    $('editEveningRow').classList.toggle('hidden', !(isSrv && s.is_fulltime));
    setMsg('editShiftMsg');
    openModal('editShiftModal');
  }

  async function saveEditedShift() {
    var id = $('editShiftId').value;
    var date = $('editShiftDate').value, ci = $('editShiftIn').value, co = $('editShiftOut').value;
    var msg = setMsg('editShiftMsg');
    if (!date || !ci || !co) { msg.textContent = t('needAll'); return; }
    var ciN = normTime24(ci), coN = normTime24(co);
    if (!ciN || !coN) { msg.textContent = t('badTime'); return; }
    var inMs = toMs(date, ciN), outMs = toMs(date, coN);
    if (outMs <= inMs) outMs += 24 * 3600 * 1000;
    if (inMs > Date.now() + 120000 || outMs > Date.now() + 120000) { msg.textContent = t('futureTime'); return; }
    var tm = parseFloat($('editShiftTips').value);
    var upd = {
      work_date: date,
      clock_in: new Date(inMs).toISOString(),
      clock_out: new Date(outMs).toISOString(),
      tips_cents: (!isNaN(tm) && tm > 0) ? Math.round(tm * 100) : 0
    };
    if (editShiftCur && editShiftCur.employees && editShiftCur.employees.role === 'server') upd.shift_type = editShiftTypeSel;
    /* 풀타임(서버): 저녁 시작 시간만 저장/해제 — 금액은 계산 때 합산 (저장된 수동 부스터는 건드리지 않음) */
    if (editShiftCur && editShiftCur.employees && editShiftCur.employees.role === 'server') {
      if ($('editFulltime').checked) {
        var evN = normTime24($('editEveningStart').value);
        if (!evN) { msg.textContent = t('badTime'); return; }
        var evMs = toMs(date, evN);
        if (evMs < inMs || evMs >= outMs) { msg.textContent = t('eveOrder'); return; }
        upd.is_fulltime = true;
        upd.evening_start = new Date(evMs).toISOString();
      } else if (editShiftCur.is_fulltime) {
        upd.is_fulltime = false;
        upd.evening_start = null;
      }
    }
    var okUp = await mgrRpcSafe('admin_update_shift', { p_id: id, p_row: upd });
    if (!okUp) { msg.textContent = t('saveFail'); return; }
    closeModal('editShiftModal');
    toast(t('toastSaved'));
    loadPayroll();
  }

  async function deleteShift() {
    var id = $('editShiftId').value;
    if (!confirm(t('confirmDelShift'))) return;
    var okDel = await mgrRpcSafe('admin_delete_shift', { p_id: id });
    if (!okDel) { $('editShiftMsg').textContent = t('delFail'); return; }
    closeModal('editShiftModal');
    toast(t('toastDeleted'));
    loadPayroll();
  }

  /* ---------- 마감 정산 (관리자 탭) ---------- */
  async function loadCloseouts() {
    var mv = $('coMonth').value;
    if (!mv) { toast(t('toastPickPeriod')); return; }
    var start = mv + '-01';
    var endD = new Date(+mv.slice(0, 4), +mv.slice(5, 7), 0);
    var end = fmtYMD(endD);
    try {
      var rows = await mgrRpc('admin_closeouts', { p_from: start, p_to: end });
      closeoutCache = { rows: rows || [], month: mv };
      renderCloseouts();
      loadWithdrawals(start, end);
    } catch (e) {
      closeoutCache = { rows: [], month: mv };
      $('coList').innerHTML = '<p class="view-desc">' + esc(t('coNoData')) + '</p>';
      $('coSummary').innerHTML = '';
    }
  }

  function renderCloseouts() {
    var rows = closeoutCache.rows;
    if (!rows.length) {
      $('coList').innerHTML = '<p class="view-desc">' + esc(t('coNoData')) + '</p>';
      $('coSummary').innerHTML = '';
      return;
    }
    var tSales = 0, tCash = 0, tTips = 0, tPurch = 0, tWd = 0, mism = 0;
    /* 날짜별 총 팁 (Jay Kim 2026-11-19): 같은 날짜 마감이 끝나는 곳에 합계 줄 */
    var dayTips = {};
    rows.forEach(function (r) { dayTips[r.work_date] = (dayTips[r.work_date] || 0) + (r.tips_cents || 0); });
    var html = '<table class="pay"><tr><th>' + esc(t('coThDate')) + '</th><th>' + esc(t('thEmployee')) +
      '</th><th>' + esc(t('coThTotalSales')) + '</th><th>' + esc(t('coThCash')) + '</th><th>' +
      esc(t('coThPurchases')) + '</th><th>' +
      esc(t('coThWithdraw')) + '</th><th>' +
      esc(t('coThOpening')) + '</th><th>' +
      esc(t('coThTips')) + '</th><th>' + esc(t('coThExpected')) + '</th><th>' + esc(t('coThCounted')) +
      '</th><th>' + esc(t('coThDiff')) + '</th><th></th></tr>';
    rows.forEach(function (r, i) {
      tSales += r.total_sales_cents || 0;
      tCash += r.cash_sales_cents || 0;
      tTips += r.tips_cents || 0;
      tPurch += r.purchases_cents || 0;
      tWd += r.withdrawal_cents || 0;
      if (Math.abs(r.diff_cents || 0) > 200) mism++;
      html += '<tr><td>' + esc(r.work_date) + '</td><td>' +
        esc((r.employees && r.employees.name) || '?') + coTypeTag(r.shift_type) + '</td><td>$' + dollars(r.total_sales_cents) +
        '</td><td>$' + dollars(r.cash_sales_cents) + '</td><td>' +
        (r.purchases_cents ? '$' + dollars(r.purchases_cents) +
          (r.purchase_note ? '<br><small>' + esc(r.purchase_note) + '</small>' : '') : '–') +
        '</td><td>' +
        (r.withdrawal_cents ? '-$' + dollars(r.withdrawal_cents) : '–') +
        '</td><td>' +
        (r.opening_cents != null ? '$' + dollars(r.opening_cents) : '–') +
        '</td><td>$' + dollars(r.tips_cents) +
        '</td><td>$' + dollars(r.expected_cents) + '</td><td>$' + dollars(r.counted_cents) +
        '</td><td>' + diffHtml(r.diff_cents) + '</td>' +
        '<td class="row-actions"><button class="btn btn-chip" data-edit-co="' + r.id + '">' + esc(t('edit')) +
        '</button> <button class="btn btn-chip btn-danger" data-del-co="' + r.id + '">' + esc(t('del')) + '</button></td></tr>';
      var next = rows[i + 1];
      if (!next || next.work_date !== r.work_date) {
        html += '<tr class="co-day-total"><td colspan="7">' + esc(r.work_date) + ' · ' + esc(t('coDayTips')) +
          '</td><td>$' + dollars(dayTips[r.work_date]) + '</td><td colspan="4"></td></tr>';
      }
    });
    html += '</table>';
    $('coList').innerHTML = html;
    $('coList').querySelectorAll('[data-edit-co]').forEach(function (b) {
      b.addEventListener('click', function () { editCloseout(b.getAttribute('data-edit-co')); });
    });
    $('coList').querySelectorAll('[data-del-co]').forEach(function (b) {
      b.addEventListener('click', function () { deleteCloseout(b.getAttribute('data-del-co')); });
    });
    $('coSummary').innerHTML =
      '<h3>' + esc(t('coSummary')) + '</h3>' +
      '<div class="co-stat-grid">' +
      statTile(t('coThTotalSales'), '$' + dollars(tSales)) +
      statTile(t('coThCash'), '$' + dollars(tCash)) +
      statTile(t('coThTips'), '$' + dollars(tTips)) +
      statTile(t('coThPurchases'), '$' + dollars(tPurch)) +
      statTile(t('coThWithdraw'), '$' + dollars(tWd)) +
      statTile(t('coMismatch'), mism) +
      '</div>';
  }

  /* ---------- 매출 (관리자 탭): 매장(마감 정산) + 배달(Otter) 일별 합산 ---------- */
  var salesCache = { store: [], delivery: [], month: '', openDate: '' };
  var CH_LABEL = { doordash: 'DoorDash', skip: 'SkipTheDishes', ubereats: 'Uber Eats' };

  async function loadSales() {
    var mv = $('salesMonth').value;
    if (!mv) { toast(t('toastPickPeriod')); return; }
    var start = mv + '-01';
    var end = fmtYMD(new Date(+mv.slice(0, 4), +mv.slice(5, 7), 0));
    var both = await Promise.all([
      mgrRpcSafe('admin_closeouts', { p_from: start, p_to: end }),
      mgrRpcSafe('admin_delivery_sales', { p_from: start, p_to: end })
    ]);
    var cos = both[0] || [], dvs = both[1] || [];
    var fd = $('salesDate').value;
    salesCache = { store: cos, delivery: dvs, month: mv, openDate: (fd && fd.slice(0, 7) === mv) ? fd : salesCache.openDate };
    renderSales();
    if (fd && fd.slice(0, 7) === mv) {
      var el = document.querySelector('[data-sales-day="' + fd + '"]');
      if (el) el.scrollIntoView({ block: 'center' });
    }
  }

  function renderSales() {
    var mv = salesCache.month;
    var y = +mv.slice(0, 4), m = +mv.slice(5, 7);
    var lastDay = new Date(y, m, 0).getDate();
    var today = todayStr();
    var storeByDay = {}, delByDay = {};
    salesCache.store.forEach(function (c) {
      var d = c.work_date; if (!storeByDay[d]) storeByDay[d] = { sales: 0, cash: 0, n: 0 };
      storeByDay[d].sales += c.total_sales_cents || 0;
      storeByDay[d].cash += c.cash_sales_cents || 0;
      storeByDay[d].n += 1;
    });
    salesCache.delivery.forEach(function (r) {
      var d = r.work_date; if (!delByDay[d]) delByDay[d] = { sales: 0, orders: 0, ch: {} };
      delByDay[d].sales += r.sales_cents || 0;
      delByDay[d].orders += r.orders || 0;
      delByDay[d].ch[r.channel] = { sales: r.sales_cents || 0, orders: r.orders || 0 };
    });
    var tStore = 0, tDel = 0, daysWith = 0, rowsHtml = '';
    for (var day = lastDay; day >= 1; day--) {
      var iso = mv + '-' + (day < 10 ? '0' : '') + day;
      if (iso > today) continue;
      var s = storeByDay[iso], dv = delByDay[iso];
      var sVal = s ? s.sales : null, dVal = dv ? dv.sales : null;
      if (sVal != null) tStore += sVal;
      if (dVal != null) tDel += dVal;
      if (sVal != null || dVal != null) daysWith += 1;
      var tot = (sVal || 0) + (dVal || 0);
      var wd = t('wdays')[new Date(y, m - 1, day).getDay()];
      var open = salesCache.openDate === iso;
      rowsHtml += '<tr class="sales-row' + (open ? ' sales-open' : '') + '" data-sales-day="' + iso + '">' +
        '<td>' + day + '일 (' + esc(wd) + ')</td>' +
        '<td>' + (sVal != null ? '$' + dollars(sVal) : '–') + '</td>' +
        '<td>' + (dVal != null ? '$' + dollars(dVal) : '–') + '</td>' +
        '<td><strong>' + ((sVal != null || dVal != null) ? '$' + dollars(tot) : '–') + '</strong></td></tr>';
      if (open) {
        var det = '';
        ['doordash', 'skip', 'ubereats'].forEach(function (ch) {
          var c = dv ? dv.ch[ch] : null;
          det += '<div>' + CH_LABEL[ch] + ': ' + (c ? '$' + dollars(c.sales) + ' · ' + c.orders + esc(t('salesOrders')) : '–') + '</div>';
        });
        if (s) det += '<div>' + esc(t('salesStore')) + ' · ' + esc(t('salesCloseouts')) + ' ' + s.n + esc(t('salesOrders')) + ' · ' + esc(t('salesCash')) + ' $' + dollars(s.cash) + '</div>';
        rowsHtml += '<tr class="sales-detail"><td colspan="4">' + det + '</td></tr>';
      }
    }
    if (!daysWith) {
      $('salesList').innerHTML = '<p class="view-desc">' + esc(t('salesNoData')) + '</p>';
    } else {
      $('salesList').innerHTML = '<table class="pay"><tr><th>' + esc(t('coThDate')) + '</th><th>' + esc(t('salesStore')) + '</th><th>' + esc(t('salesDelivery')) + '</th><th>' + esc(t('salesTotal')) + '</th></tr>' + rowsHtml + '</table>';
      $('salesList').querySelectorAll('.sales-row').forEach(function (tr) {
        tr.addEventListener('click', function () {
          var d = tr.getAttribute('data-sales-day');
          salesCache.openDate = (salesCache.openDate === d) ? '' : d;
          renderSales();
        });
      });
    }
    var tAll = tStore + tDel;
    $('salesSummary').innerHTML =
      '<div class="co-stat-grid">' +
      statTile(t('salesStore'), '$' + dollars(tStore)) +
      statTile(t('salesDelivery'), '$' + dollars(tDel)) +
      statTile(t('salesTotal'), '$' + dollars(tAll)) +
      statTile(t('salesAvg'), '$' + dollars(daysWith ? Math.round(tAll / daysWith) : 0)) +
      '</div>';
  }

  /* 마감 정산 수정/삭제 (관리자 권한) */
  function editCloseout(id) {
    var r = (closeoutCache.rows || []).find(function (x) { return x.id === id; });
    if (!r) return;
    fillCloseoutForm(r);
    coReturnToToday = false;
    openModal('closeoutModal');
  }

  async function deleteCloseout(id) {
    if (!confirm(t('confirmDelCo'))) return;
    var okDc = await mgrRpcSafe('admin_delete_closeout', { p_id: id });
    if (!okDc) { toast(t('delFail')); return; }
    toast(t('toastDeleted'));
    loadCloseouts();
  }

  /* ---------- 돈통 인출 (관리자 탭) ---------- */
  function openWithdrawModal() {
    $('wdDate').value = todayStr();
    $('wdAmount').value = '';
    $('wdNote').value = '';
    $('wdPw').value = '';
    setMsg('wdMsg');
    openModal('withdrawModal');
    setTimeout(function () { $('wdAmount').focus(); }, 50);
  }

  async function saveWithdrawal() {
    var msg = setMsg('wdMsg');
    var amt = parseCents($('wdAmount').value);
    if (!amt || amt <= 0) { msg.textContent = t('wdAmountNeed'); return; }
    var pw = $('wdPw').value;
    if (!pw) { msg.textContent = t('wdPwNeed'); return; }
    var date = $('wdDate').value;
    if (!date) { msg.textContent = t('needAll'); return; }
    /* false = 비밀번호 틀림이므로 mgrRpc(세션 만료 알림) 대신 rpc 그대로 */
    var ok = await rpcSafe('admin_add_withdrawal', {
      p_token: mgrToken, p_pw: pw, p_date: date,
      p_amount_cents: amt, p_note: ($('wdNote').value || '').trim()
    });
    if (!ok) { msg.textContent = t('wdPwWrong'); return; }
    closeModal('withdrawModal');
    toast(t('toastSaved'));
    if ($('coMonth').value) loadCloseouts();
  }

  async function loadWithdrawals(start, end) {
    /* 빈 달이면 null이 올 수 있어 mgrRpc(세션 만료 알림) 대신 rpc 그대로 */
    wdCache = (await rpcSafe('admin_withdrawals', { p_token: mgrToken, p_from: start, p_to: end })) || [];
    renderWithdrawals();
  }

  function renderWithdrawals() {
    var el = $('wdList');
    if (!el) return;
    if (!wdCache.length) {
      el.innerHTML = '<p class="view-desc">' + esc(t('wdEmpty')) + '</p>';
      return;
    }
    var tot = 0;
    var html = '<table class="pay"><tr><th>' + esc(t('coThDate')) + '</th><th>' +
      esc(t('coThWithdraw')) + '</th><th>' + esc(t('wdNote')) + '</th><th></th></tr>';
    wdCache.forEach(function (r) {
      tot += r.amount_cents || 0;
      html += '<tr><td>' + esc(r.work_date) + '</td><td>$' + dollars(r.amount_cents) +
        '</td><td>' + (r.note ? esc(r.note) : '–') + '</td>' +
        '<td class="row-actions"><button class="btn btn-chip btn-danger" data-del-wd="' + r.id + '">' +
        esc(t('del')) + '</button></td></tr>';
    });
    html += '</table>';
    html += '<p class="wd-total">' + esc(t('wdMonthTotal')) + ': $' + dollars(tot) + '</p>';
    el.innerHTML = html;
    el.querySelectorAll('[data-del-wd]').forEach(function (b) {
      b.addEventListener('click', function () { deleteWithdrawal(b.getAttribute('data-del-wd')); });
    });
  }

  async function deleteWithdrawal(id) {
    if (!confirm(t('confirmDelWd'))) return;
    var ok = await mgrRpcSafe('admin_delete_withdrawal', { p_id: id });
    if (!ok) { toast(t('delFail')); return; }
    toast(t('toastDeleted'));
    if ($('coMonth').value) loadCloseouts();
  }

  /* ---------- 예약 (관리자 탭) ---------- */
  /* 시간 선택: 11:00~20:30, 30분 간격 (value는 24h "19:00", 표시는 12h "7:00 PM") */
  function fmtTime12(hhmm) {
    var parts = String(hhmm || '').split(':');
    var h = parseInt(parts[0], 10);
    var m = parts[1] || '00';
    if (isNaN(h)) return String(hhmm || '');
    var ap = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ':' + m + ' ' + ap;
  }

  function initResTimeSlots() {
    var sel = $('resTime');
    if (!sel || sel.options.length) return;
    var html = '';
    for (var mins = 11 * 60; mins <= 20 * 60 + 30; mins += 30) {
      var h = Math.floor(mins / 60);
      var mm = mins % 60;
      var v = (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
      html += '<option value="' + v + '">' + fmtTime12(v) + '</option>';
    }
    sel.innerHTML = html;
  }

  /* 'YYYY-MM-DD'를 로컬 날짜로 파싱 (시간대 밀림 방지) */
  function parseResDate(s) {
    var p = String(s || '').split('-');
    return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1);
  }

  /* ---------- 시간표 (구글시트 'server schedule' 연동, 자체 UI) ---------- */
  var SCHED_SHEET_ID = '1Q3rupaZzhqr6REPvdzrBUmTYv90aVx-FPjn4nlDWR_s';
  var schedData = null; /* {days:[...], rows:[{name, cells:[...]}]} */
  function schedCellText(cell) {
    if (!cell) return '';
    var v = cell.f != null ? cell.f : cell.v;
    return v == null ? '' : String(v).trim();
  }
  function schedName(s) {
    s = String(s || '').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
  }
  function openSchedule() {
    $('schedModal').classList.remove('hidden');
    if (!schedData) {
      $('schedToday').innerHTML = '';
      $('schedBody').innerHTML = '<p class="view-desc">' + esc(t('schedLoading')) + '</p>';
    }
    loadSchedule();
  }
  function loadSchedule() {
    var url = 'https://docs.google.com/spreadsheets/d/' + SCHED_SHEET_ID + '/gviz/tq?tqx=out:json&gid=0&headers=0';
    return fetch(url).then(function (r) { /* 근무시간 확인에서 await 할 수 있게 promise 반환 (실패해도 resolve) */
      if (!r.ok) throw new Error('http ' + r.status);
      return r.text();
    }).then(function (txt) {
      var s = txt.indexOf('{'), e = txt.lastIndexOf('}');
      if (s < 0 || e <= s) throw new Error('bad payload');
      var data = JSON.parse(txt.slice(s, e + 1));
      var rows = (data.table && data.table.rows) || [];
      var parsed = rows.map(function (r) {
        var c = (r && r.c) || [];
        return { name: schedCellText(c[0]), cells: [1, 2, 3, 4, 5, 6, 7].map(function (i) { return schedCellText(c[i]); }) };
      }).filter(function (r) { return r.name || r.cells.some(function (x) { return x; }); });
      if (!parsed.length) throw new Error('empty');
      schedData = { days: parsed[0].cells, rows: parsed.slice(1) };
      renderSchedule();
      var now = new Date();
      $('schedUpdated').textContent = t('schedUpdated') + ' ' + now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }).catch(function () {
      if (!schedData) {
        $('schedToday').innerHTML = '';
        $('schedBody').innerHTML = '<p class="view-desc">' + esc(t('schedError')) + '</p>';
      }
    });
  }
  function schedChip(val) {
    var v = String(val || '').trim();
    if (!v) return '<span class="sch-none">–</span>';
    if (/^x$/i.test(v)) return '<span class="sch-off">' + esc(t('schedOff')) + '</span>';
    if (/^full$/i.test(v)) return '<span class="sch-chip sch-full">Full</span>';
    var m = v.match(/^(\d{1,2})/);
    var morning = m && (+m[1] >= 9 && +m[1] <= 11);
    return '<span class="sch-chip ' + (morning ? 'sch-am' : 'sch-pm') + '">' + esc(v) + '</span>';
  }
  function renderSchedule() {
    if (!schedData) return;
    var today = vancouverNow().getDay(); /* 밴쿠버 기준 요일, 0=Sun … 6=Sat, 시트 열 순서와 동일 */
    var workers = schedData.rows.filter(function (r) {
      var v = r.cells[today];
      return v && !/^x$/i.test(v);
    });
    var th = '<div class="sch-today-head">📅 ' + esc(t('schedToday')) + '</div>';
    if (workers.length) {
      th += '<div class="sch-today-list">' + workers.map(function (r) {
        return '<span class="sch-today-chip"><b>' + esc(schedName(r.name)) + '</b> ' + esc(r.cells[today]) + '</span>';
      }).join('') + '</div>';
    } else {
      th += '<p class="view-desc">' + esc(t('schedNobody')) + '</p>';
    }
    $('schedToday').innerHTML = th;
    var html = '<div class="sch-wrap"><table class="sch-table"><thead><tr><th class="sch-name-col"></th>' +
      schedData.days.map(function (d, i) {
        return '<th class="' + (i === today ? 'sch-today-col' : '') + '">' + esc(d) + '</th>';
      }).join('') + '</tr></thead><tbody>' +
      schedData.rows.map(function (r) {
        return '<tr><th class="sch-name-col">' + esc(schedName(r.name)) + '</th>' +
          r.cells.map(function (c, i) {
            return '<td class="' + (i === today ? 'sch-today-col' : '') + '">' + schedChip(c) + '</td>';
          }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
    $('schedBody').innerHTML = html;
  }

  /* 예약 모달 열기 (출퇴근 화면·매니저 예약 탭 공용) */
  /* 예약 달력의 보고 있는 달 (없으면 밴쿠버 기준 이번 달) */
  function ensureResMonth() {
    if (!resViewMonth) {
      var n = vancouverNow();
      resViewMonth = new Date(n.getFullYear(), n.getMonth(), 1);
    }
  }
  /* v53 (2026-12-08, Jay): 예약은 book.tripleup.ca 지모코 사장님 앱으로 분리. 예약 버튼은 그 앱을 연다.
     예전 예약 기록은 Supabase reservations 표에 그대로 보관 (아래 예약 모달 코드는 쓰지 않음) */
  var BOOKING_OWNER_APP = 'https://book.tripleup.ca/jimoco/owner/';
  function openResModal() {
    window.open(BOOKING_OWNER_APP, '_blank', 'noopener');
  }
  function openResModalOld() {
    ensureResMonth();
    $('resModal').classList.remove('hidden');
    resetResForm();
    loadReservations();
  }

  function moveResMonth(delta) {
    ensureResMonth();
    resViewMonth = new Date(resViewMonth.getFullYear(), resViewMonth.getMonth() + delta, 1);
    renderReservations();
  }

  /* resViewMonth의 'YYYY-MM' 접두사 (res_date 문자열 비교용) */
  function resMonthPrefix() {
    var m = resViewMonth.getMonth() + 1;
    return resViewMonth.getFullYear() + '-' + (m < 10 ? '0' : '') + m;
  }

  async function loadReservations() {
    var res = await supabase.from('reservations').select('*')
      .order('res_date', { ascending: true })
      .order('res_time', { ascending: true });
    if (res.error) { toast(t('loadFail')); return; }
    resCache = res.data || [];
    renderReservations();
  }

  function renderReservations() {
    ensureResMonth();
    $('resMonthLabel').textContent = monthLabel(resViewMonth.getFullYear(), resViewMonth.getMonth());
    var today = todayStr();
    var prefix = resMonthPrefix();
    var wdNames = t('wdays');
    function resRowsHtml(list) {
      var h = '';
      list.forEach(function (r) {
        var open = String(resExpandedId) === String(r.id);
        var contact = [];
        if (r.email) contact.push(esc(r.email));
        if (r.phone) contact.push(esc(r.phone));
        if (r.note) contact.push(esc(r.note));
        h += '<div class="res-row' + (open ? ' open' : '') + '" data-res-toggle="' + r.id + '">' +
          '<div class="res-sum">' +
          '<span class="res-time">' + esc(fmtTime12(r.res_time)) + '</span>' +
          '<span class="res-name">' + esc(r.guest_name) + '</span>' +
          '<span class="res-party">' + (r.party_size || 0) + esc(t('resPartyUnit')) + '</span>' +
          '</div>' +
          '<div class="res-detail">' +
          (contact.length ? '<div class="res-contact">' + contact.join(' · ') + '</div>' : '') +
          '<div class="res-links">' +
          '<span class="res-link" data-edit-res="' + r.id + '">' + esc(t('resEdit')) + '</span>' +
          '<span class="res-link" data-print-res="' + r.id + '">' + esc(t('resPrintBtn')) + '</span>' +
          '<span class="res-link res-link-danger" data-del-res="' + r.id + '">' + esc(t('resDelete')) + '</span>' +
          '</div></div></div>';
      });
      return h;
    }
    var html = '';
    /* 1) 오늘 예약 — 항상 맨 위, 시간·이름·인원만 */
    var todays = resCache.filter(function (r) { return r.res_date === today; });
    html += '<h3 class="res-group">' + esc(t('resTodayTitle')) + '</h3>';
    html += todays.length ? resRowsHtml(todays) : '<p class="view-desc">' + esc(t('resNoToday')) + '</p>';
    /* 2) 달력 — 예약 있는 날은 건수 배지, 눌러서 그날 예약 확인 */
    var y = resViewMonth.getFullYear(), mo = resViewMonth.getMonth();
    var firstDow = new Date(y, mo, 1).getDay();
    var daysInMonth = new Date(y, mo + 1, 0).getDate();
    var counts = {};
    resCache.forEach(function (r) {
      var ds = String(r.res_date || '');
      if (ds.slice(0, 7) === prefix) counts[ds] = (counts[ds] || 0) + 1;
    });
    if (!resSelDate || resSelDate.slice(0, 7) !== prefix) {
      resSelDate = (prefix === today.slice(0, 7)) ? today : prefix + '-01';
    }
    html += '<div class="res-cal">';
    wdNames.forEach(function (w) { html += '<div class="res-cal-dow">' + esc(w) + '</div>'; });
    for (var i = 0; i < firstDow; i++) html += '<div></div>';
    for (var day = 1; day <= daysInMonth; day++) {
      var ds2 = prefix + '-' + (day < 10 ? '0' : '') + day;
      var cls = 'res-cal-day' + (ds2 === today ? ' today' : '') + (ds2 === resSelDate ? ' sel' : '') + (ds2 < today ? ' past' : '');
      html += '<button class="' + cls + '" data-cal-date="' + ds2 + '"><span class="res-cal-num">' + day + '</span>' +
        (counts[ds2] ? '<span class="res-cal-dot"></span>' : '<span class="res-cal-nodot"></span>') + '</button>';
    }
    html += '</div>';
    /* 3) 선택한 날짜의 예약 */
    var selRows = resCache.filter(function (r) { return r.res_date === resSelDate; });
    var sd = parseResDate(resSelDate);
    var selTitle = lang === 'ko'
      ? (sd.getMonth() + 1) + '월 ' + sd.getDate() + '일 (' + wdNames[sd.getDay()] + ')'
      : EN_MONTHS[sd.getMonth()].slice(0, 3) + ' ' + sd.getDate() + ' (' + wdNames[sd.getDay()] + ')';
    html += '<h3 class="res-group">' + esc(selTitle) +
      (resSelDate === today ? ' <span class="res-badge res-badge-today">' + esc(t('resToday')) + '</span>' : '') + '</h3>';
    html += selRows.length ? resRowsHtml(selRows) : '<p class="view-desc">' + esc(t('resEmpty')) + '</p>';
    $('resList').innerHTML = html;
  }

  /* 예약 1건 전표 인쇄 (POS 전표 형식: 라벨 작게·값 크고 굵게, 요일은 날짜 아래 줄.
     라벨과 날짜·요일 표기는 POS 전표와 동일하게 영어 고정) */
  function printOneReservation(id) {
    var r = resCache.find(function (x) { return String(x.id) === String(id); });
    if (!r) return;
    var enDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var d = parseResDate(r.res_date);
    var dateTxt = d.getFullYear() + '-' + EN_MONTHS[d.getMonth()].slice(0, 3) + '-' + pad2(d.getDate());
    var html = '<div class="slip">' +
      '<div class="slip-head">&gt;&gt;&gt; RESERVATION &lt;&lt;&lt;</div>' +
      '<div class="slip-label">Date &amp; Time:</div>' +
      '<div class="slip-value">' + esc(dateTxt + ' ' + fmtTime12(r.res_time)) + '</div>' +
      '<div class="slip-value">' + enDays[d.getDay()] + '</div>' +
      '<div class="slip-label">Customer Name:</div>' +
      '<div class="slip-value">' + esc(r.guest_name) + '</div>';
    if (r.phone) {
      html += '<div class="slip-label">Phone No.:</div>' +
        '<div class="slip-value">' + esc(r.phone) + '</div>';
    }
    html += '<div class="slip-label"># of Guests:</div>' +
      '<div class="slip-value">' + (r.party_size || 0) + '</div>' +
      '<div class="slip-label">Memo:</div>' +
      '<div class="slip-note">' + (r.note ? esc(r.note) : '&nbsp;') + '</div>' +
      '</div>';
    $('resPrintArea').innerHTML = html;
    window.print();
  }

  /* 저장 중 버튼 잠금: 느린 인터넷에서 여러 번 눌러 같은 예약이 여러 개 생기던 문제 (2026-12-01) */
  var savingRes = false;
  async function saveReservation() {
    if (savingRes) return;
    savingRes = true;
    var btn = $('resSave');
    btn.disabled = true;
    try { await saveReservationInner(); }
    finally { savingRes = false; btn.disabled = false; }
  }

  async function saveReservationInner() {
    var name = $('resName').value.trim();
    var date = $('resDate').value;
    var time = $('resTime').value;
    var party = parseInt($('resParty').value, 10);
    if (!name || !date || !time || !party || party < 1) { alert(t('resNeedFields')); return; }
    var payload = {
      guest_name: name,
      email: $('resEmail').value.trim() || null,
      phone: $('resPhone').value.trim() || null,
      res_date: date,
      res_time: time,
      party_size: party,
      note: $('resNote').value.trim() || null
    };
    var wasEditing = editingResId;
    var res;
    if (editingResId) {
      payload.updated_at = new Date().toISOString();
      res = await supabase.from('reservations').update(payload).eq('id', editingResId);
    } else {
      /* 같은 이름·날짜·시간 예약이 이미 있으면 한 번 더 확인 */
      var dup = await supabase.from('reservations').select('id')
        .eq('res_date', date).eq('res_time', time).ilike('guest_name', name).limit(1);
      if (!dup.error && dup.data && dup.data.length && !confirm(t('resDupConfirm'))) return;
      payload.source = 'manual';
      res = await supabase.from('reservations').insert(payload);
    }
    if (res.error) { toast(t('saveFail') + res.error.message); return; }
    toast(t('toastSaved'));
    /* 수정한 예약이 다른 달이면 그 달로 이동해 결과가 보이게 */
    if (wasEditing) {
      var pd = parseResDate(date);
      resViewMonth = new Date(pd.getFullYear(), pd.getMonth(), 1);
    }
    resetResForm();
    loadReservations();
  }

  function editReservation(id) {
    var r = resCache.find(function (x) { return x.id === id; });
    if (!r) return;
    editingResId = id;
    $('resName').value = r.guest_name || '';
    $('resEmail').value = r.email || '';
    $('resPhone').value = r.phone || '';
    $('resDate').value = r.res_date || '';
    $('resTime').value = r.res_time || '';
    $('resParty').value = r.party_size || 2;
    $('resNote').value = r.note || '';
    $('resSave').textContent = t('resSaveEdit');
    window.scrollTo(0, 0);
  }

  function resetResForm() {
    editingResId = null;
    $('resName').value = '';
    $('resEmail').value = '';
    $('resPhone').value = '';
    $('resDate').value = todayStr();
    $('resTime').selectedIndex = 0;
    $('resParty').value = 2;
    $('resNote').value = '';
    $('resSave').textContent = t('resAdd');
  }

  async function deleteReservation(id) {
    if (!confirm(t('resDelConfirm'))) return;
    var res = await supabase.from('reservations').delete().eq('id', id);
    if (res.error) { toast(t('delFail') + res.error.message); return; }
    if (editingResId === id) resetResForm();
    toast(t('toastDeleted'));
    loadReservations();
  }

  /* ---------- CSV ---------- */
  function csvCell(v) {
    return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  }
  /* CSV \ud30c\uc77c \uc800\uc7a5 (\uc5d1\uc140 \ud55c\uae00 \uae68\uc9d0 \ubc29\uc9c0 BOM \ud3ec\ud568) */
  function downloadCsv(filename, lines) {
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  function exportCSV() {
    var c = payrollCache.computed;
    if (!c || !c.rows.length) { toast(t('toastNoCsv')); return; }
    var lines = [t('csvDateRange') + ',' + payrollCache.start + ' ~ ' + payrollCache.end];
    lines.push([t('thEmployee'), t('thRole'), t('thHours'),
      t('thRate') + ' ($)', t('thWage') + ' ($)',
      t('thBooster') + ' ($)', t('thHoliday') + ' ($)', t('thBonus') + ' ($)',
      t('thTips') + ' ($)', t('thKShare') + ' ($)', t('thTotal') + ' ($)'].map(csvCell).join(','));
    c.rows.forEach(function (p) {
      lines.push([p.name, roleName(p.role), p.hours.toFixed(2),
        dollars(p.rate), dollars(p.wage),
        dollars(p.booster), dollars(p.holiday), dollars(p.booster + p.holiday),
        dollars(p.tips), dollars(p.kshare), dollars(p.total)
      ].map(csvCell).join(','));
    });
    downloadCsv('jimoco-payroll-' + payrollCache.start + '_' + payrollCache.end + '.csv', lines);
  }

  /* =====================================================================
     급여명세서 (오너 전용, v41): 원천징수 계산 + 수표·명세서 인쇄 + 확정 저장
     (급여·부스터·팁 계산은 computePayroll 결과를 그대로 받아 쓰고, 여기서는 바꾸지 않음)
     ===================================================================== */
  /* PAYCALC-START — BC 세미먼슬리 원천징수 (CRA T4127 옵션1 방식). 회계사 2026-11-15 명세서와 0~2센트 이내 일치 확인.
     보너스는 회계사 명세서처럼 '보너스 방식'으로 과세. 단위는 달러 (회계사 명세서와 같은 2자리 반올림). */
  /* 2026년 7–12월 값: CRA T4127 Payroll Deductions Formulas, July 2026 (BC는 7월 개정분을 연 환산해 반영).
     매년 1월·7월에 이 객체 숫자만 새 T4127 값으로 바꾸면 됩니다. */
  var PAY_RULES = {
    periods: 24,                      /* 세미먼슬리 */
    cppRate: 0.0595, cppBaseRate: 0.0495, cppEnhRate: 0.01, cppExempt: 3500, ympe: 74600,  /* CPP (기본 4.95% + 추가 1%) */
    eiRate: 0.0163, eiMie: 68900,     /* EI */
    fed: [[58523, 0.14], [117045, 0.205], [181440, 0.26], [258482, 0.29], [Infinity, 0.33]],
    fedLowRate: 0.14, fedBpa: 16452, cea: 1501,
    bcLowRate: 0.0614,                /* 7–12월 비례 BC 최저세율 */
    bc: [[50363, 0.0614], [100728, 0.077], [115648, 0.105], [140430, 0.1229],
      [190405, 0.147], [265545, 0.168], [Infinity, 0.205]],
    bcBpa: 13216,
    bcRedMax: 805, bcRedTh: 25570, bcRedRate: 0.0356,  /* BC 세액 감면 (7–12월 비례 최대액) */
    vacRate: 0.04                     /* 휴가수당: 임금의 4% (보너스 제외, 회계사와 동일) */
  };

  function r2(x) { return Number((x + 1e-9).toFixed(2)); }
  function payBracket(a, table) {
    var tax = 0, lo = 0;
    table.forEach(function (b) {
      if (a > lo) tax += (Math.min(a, b[0]) - lo) * b[1];
      lo = b[0];
    });
    return tax;
  }
  function payCpp(pi, exempt) {
    if (exempt) return 0;
    var R = PAY_RULES, max = r2(R.cppRate * (R.ympe - R.cppExempt));
    var c = r2(R.cppRate * (pi - r2(R.cppExempt / R.periods)));
    return Math.max(0, Math.min(c, max));
  }
  function payEi(ie, exempt) {
    if (exempt) return 0;
    var R = PAY_RULES;
    return Math.max(0, Math.min(r2(R.eiRate * ie), r2(R.eiRate * R.eiMie)));
  }
  /* 연 환산 과세소득 a 에 대한 연방 + BC 연간 세액 */
  function payAnnualTax(a, cppAnnual, eiAnnual) {
    var R = PAY_RULES;
    a = Math.max(a, 0);
    var credBase = cppAnnual * (R.cppBaseRate / R.cppRate) + eiAnnual;
    var fed = payBracket(a, R.fed) - R.fedLowRate * R.fedBpa - R.fedLowRate * credBase - R.fedLowRate * Math.min(a, R.cea);
    fed = Math.max(fed, 0);
    var bc = payBracket(a, R.bc) - R.bcLowRate * R.bcBpa - R.bcLowRate * credBase;
    bc = Math.max(bc, 0);
    var red = Math.max(0, R.bcRedMax - R.bcRedRate * Math.max(0, a - R.bcRedTh));
    bc = Math.max(bc - red, 0);
    return fed + bc;
  }
  /* regular = 이번 기간 정기 급여 (임금 + 휴가수당), bonus = 보너스(일시금).
     opt: { eiExempt, cppExempt, ytdCpp, ytdEi } — YTD는 연간 최대 CPP/EI 한도에만 사용 */
  function payStub(regular, bonus, opt) {
    var R = PAY_RULES, P = R.periods, o = opt || {};
    bonus = bonus || 0;
    var gross = regular + bonus;
    var c = payCpp(gross, o.cppExempt);
    var e = payEi(gross, o.eiExempt);
    var cReg = payCpp(regular, o.cppExempt);
    var eReg = payEi(regular, o.eiExempt);
    var enh = R.cppEnhRate / R.cppRate;
    var aReg = P * (regular - cReg * enh);
    var tReg = payAnnualTax(aReg, P * cReg, P * eReg) / P;
    var tBonus = 0;
    if (bonus) {
      var cB = c - cReg, eB = e - eReg;
      var aB = aReg + bonus - cB * enh;
      tBonus = payAnnualTax(aB, P * cReg + cB, P * eReg + eB) - payAnnualTax(aReg, P * cReg, P * eReg);
    }
    /* 연간 한도: 올해 이미 낸 CPP/EI가 최대치에 가까우면 남은 만큼만 (세액 계산은 위 값 그대로) */
    c = Math.max(0, Math.min(c, r2(R.cppRate * (R.ympe - R.cppExempt)) - (o.ytdCpp || 0)));
    e = Math.max(0, Math.min(e, r2(R.eiRate * R.eiMie) - (o.ytdEi || 0)));
    var tax = r2(tReg + tBonus);
    return { gross: r2(gross), cpp: r2(c), ei: r2(e), tax: tax, net: r2(gross - c - e - tax) };
  }
  /* PAYCALC-END */

  /* 수표 금액 영문 표기: 1234.56 -> "One Thousand Two Hundred Thirty-Four and 56/100" */
  var W_ONES = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
  var W_TENS = '_ _ Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
  function amountWords(n) {
    function under1000(x) {
      var out = [];
      if (x >= 100) { out.push(W_ONES[Math.floor(x / 100)] + ' Hundred'); x %= 100; }
      if (x >= 20) { out.push(W_TENS[Math.floor(x / 10)] + (x % 10 ? '-' + W_ONES[x % 10] : '')); x = 0; }
      if (x) out.push(W_ONES[x]);
      return out.join(' ');
    }
    var totalCents = Math.round(n * 100);
    var dol = Math.floor(totalCents / 100), cents = totalCents % 100;
    var parts = [];
    if (dol >= 1000) parts.push(under1000(Math.floor(dol / 1000)) + ' Thousand');
    if (dol % 1000 || !parts.length) parts.push(dol % 1000 ? under1000(dol % 1000) : 'Zero');
    return parts.join(' ') + ' and ' + pad2(cents) + '/100';
  }
  function payHhmm(h) { var m = Math.round(h * 60); return Math.floor(m / 60) + ':' + pad2(m % 60); }
  function payMoney(x) {
    return (Math.round(x * 100) / 100 + 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  var PAY_YTD_KEYS = ['wage', 'bonus', 'vac', 'cpp', 'ei', 'tax', 'net'];
  var PAY_COMPANY = '1131726 B.C., 1046A Austin Avenue, Coquitlam, BC, V3K3P3';
  var payProfiles = [];
  var payStubData = null; /* { start, end, rows, missing, late } */

  async function loadPayProfiles() {
    payProfiles = (await mgrRpcSafe('admin_payroll_profiles', {})) || [];
    return payProfiles;
  }

  /* ----- 급여 정보 편집 ----- */
  async function openPayProfiles() {
    if (managerRole !== 'owner') return;
    resetPayProfileForm();
    openModal('ppModal');
    await loadPayProfiles();
    renderPayProfiles();
  }
  function renderPayProfiles() {
    $('ppList').innerHTML = payProfiles.map(function (pf) {
      var kind = pf.salary_cents != null ? t('ppSalaried') + ' $' + dollars(pf.salary_cents) : t('ppHourly');
      return '<div class="emp-card" data-pp="' + esc(pf.id) + '"><span class="grow">' +
        '<span class="emp-primary-line">' + esc(pf.name) + '</span>' +
        '<small>' + esc(kind) + (pf.active === false ? ' · ' + esc(t('ppInactive')) : '') + '</small></span>' +
        '<button type="button" class="btn btn-chip emp-edit-btn">' + esc(t('edit')) + '</button></div>';
    }).join('') || '<p class="view-desc">' + esc(t('ppEmpty')) + '</p>';
  }
  function payEmpOptions(sel) {
    var list = (allEmployees.length ? allEmployees : employees).filter(function (e) { return !e.pending; });
    $('ppEmp').innerHTML = '<option value="">' + esc(t('ppNoEmp')) + '</option>' + empOptions(list);
    $('ppEmp').value = sel || '';
  }
  function resetPayProfileForm() {
    $('ppForm').reset();
    $('ppId').value = '';
    $('ppActive').checked = true;
    $('ppFormTitle').textContent = t('ppNew');
    payEmpOptions('');
    setMsg('ppMsg');
  }
  function fillPayProfileForm(pf) {
    resetPayProfileForm();
    $('ppId').value = pf.id;
    $('ppFormTitle').textContent = t('ppEditTitle') + pf.name;
    $('ppName').value = pf.name || '';
    payEmpOptions(pf.employee_id || '');
    $('ppAddr').value = pf.address || '';
    $('ppSalary').value = pf.salary_cents != null ? (pf.salary_cents / 100).toFixed(2) : '';
    $('ppEiEx').checked = !!pf.ei_exempt;
    $('ppCppEx').checked = !!pf.cpp_exempt;
    $('ppWkCap').checked = !!pf.weekend_cap;
    $('ppActive').checked = pf.active !== false;
    $('ppYtdAsOf').value = pf.ytd_as_of || '';
    var y = pf.ytd || {};
    PAY_YTD_KEYS.forEach(function (k) { $('ppYtd_' + k).value = y[k] != null ? y[k] : ''; });
    $('ppName').focus();
  }
  async function savePayProfile(ev) {
    ev.preventDefault();
    var msg = setMsg('ppMsg');
    var name = $('ppName').value.trim();
    if (!name) { msg.textContent = t('needName'); return; }
    var sal = parseFloat($('ppSalary').value);
    var salaryCents = isNaN(sal) ? null : Math.round(sal * 100);
    if (salaryCents == null && !$('ppEmp').value) { msg.textContent = t('ppNeedEmp'); return; }
    var ytd = {};
    PAY_YTD_KEYS.forEach(function (k) { var v = parseFloat($('ppYtd_' + k).value); ytd[k] = isNaN(v) ? 0 : r2(v); });
    var row = {
      employee_id: $('ppEmp').value || null,
      name: name,
      address: $('ppAddr').value.replace(/\r/g, '').trim(),
      salary_cents: salaryCents,
      ei_exempt: $('ppEiEx').checked,
      cpp_exempt: $('ppCppEx').checked,
      weekend_cap: $('ppWkCap').checked,
      ytd_as_of: $('ppYtdAsOf').value || null,
      ytd: ytd,
      active: $('ppActive').checked
    };
    var r = await mgrRpcSafe('admin_save_payroll_profile', { p_id: $('ppId').value || null, p_row: row });
    if (!r || !r.ok) { msg.textContent = t('saveFail'); return; }
    await loadPayProfiles();
    renderPayProfiles();
    resetPayProfileForm();
    toast(t('toastSaved'));
  }

  /* ----- 명세서 만들기 ----- */
  /* 이번 기간 전까지의 올해 누계 = 프로필 YTD(기준일까지) + 기준일 이후·이번 기간 이전에 확정 저장한 기간들 */
  function payPriorYtd(pf, runs, start) {
    var year = start.slice(0, 4);
    var asOf = pf.ytd_as_of ? String(pf.ytd_as_of).slice(0, 10) : '';
    var useBase = !!asOf && asOf.slice(0, 4) === year && asOf < start;
    var y = {};
    PAY_YTD_KEYS.forEach(function (k) { y[k] = useBase ? (+(pf.ytd || {})[k] || 0) : 0; });
    runs.forEach(function (r) {
      if (r.profile_id !== pf.id || String(r.period_start).slice(0, 4) !== year) return;
      if (String(r.period_end) >= start) return;              /* 이번 기간·이후는 제외 */
      if (useBase && String(r.period_start) <= asOf) return;  /* 기준 YTD에 이미 포함 */
      PAY_YTD_KEYS.forEach(function (k) { y[k] += +((r.data || {})[k]) || 0; });
    });
    PAY_YTD_KEYS.forEach(function (k) { y[k] = r2(y[k]); });
    return { ytd: y, late: !!asOf && asOf.slice(0, 4) === year && asOf >= start };
  }

  /* 기간(YYYY-MM-DD ~ YYYY-MM-DD) 안의 금·토·일 날짜 수 */
  function payFriSatSunCount(start, end) {
    var d = new Date(start + 'T12:00:00Z'), e = new Date(end + 'T12:00:00Z'), n = 0;
    for (; d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
      var w = d.getUTCDay();
      if (w === 5 || w === 6 || w === 0) n++;
    }
    return n;
  }

  async function buildPayStubs() {
    var c = payrollCache.computed;
    if (!c) { toast(t('psNeedLoad')); return null; }
    var start = payrollCache.start, end = payrollCache.end;
    var got = await Promise.all([
      loadPayProfiles(),
      mgrRpcSafe('admin_payroll_runs', { p_from: start.slice(0, 4) + '-01-01', p_to: end }),
      mgrRpcSafe('admin_pay_adjustments', { p_start: start, p_end: end })
    ]);
    var runs = got[1] || [];
    /* 다음 급여에 더해 줄 시간 (pay_adjustments, v47): 이 기간과 정확히 같은 기간으로 등록된 것만 시급 × 시간으로 더함 */
    var adjMin = {}, adjList = [];
    (got[2] || []).forEach(function (a) {
      if (a.period_start === start && a.period_end === end) adjMin[a.employee_id] = (adjMin[a.employee_id] || 0) + a.minutes;
    });
    var byEmp = {}, linked = {}, linkedNames = {};
    c.rows.forEach(function (p) { byEmp[p.id] = p; });
    /* 같은 사람이 서버·주방 직원으로 따로 등록된 경우(오너) 팁은 같은 이름의 기록을 모두 합친다 */
    function nameKey(n) { return String(n || '').trim().toLowerCase(); }
    function tipsFor(p) {
      if (!p) return 0;
      var key = nameKey(p.name), sum = 0;
      c.rows.forEach(function (q) { if (nameKey(q.name) === key) sum += q.tips + q.kshare; });
      return sum / 100;
    }
    var rows = [], late = [];
    payProfiles.forEach(function (pf) {
      if (pf.active === false) return;
      if (pf.employee_id) linked[pf.employee_id] = true;
      var p = pf.employee_id ? byEmp[pf.employee_id] : null;
      if (pf.employee_id) {
        var le = (allEmployees.length ? allEmployees : employees).filter(function (e) { return e.id === pf.employee_id; })[0];
        if (le) linkedNames[nameKey(le.name)] = true;
      }
      var salaried = pf.salary_cents != null;
      var adj = (!salaried && pf.employee_id && adjMin[pf.employee_id]) || 0;
      if (!salaried && !p && adj && le && le.hourly_rate_cents) {
        p = { name: le.name, hours: 0, wage: 0, rate: le.hourly_rate_cents, booster: 0, holiday: 0, tips: 0, kshare: 0 };
      }
      if (!salaried && !(p && (p.hours > 0 || adj))) return;  /* 시급제인데 이번 기간 근무 없음 */
      var wage = salaried ? pf.salary_cents / 100 : p.wage / 100;
      var bonus = salaried ? 0 : (p.booster + p.holiday) / 100;
      var stubHours = salaried ? null : p.hours;
      /* 주 24시간 제한 직원: 명세서 시간 = 기간 안의 금·토·일 × 8시간, 나머지 시간 × 시급은 보너스로 (Jay Kim 2026-11-19, Anil) */
      if (!salaried && pf.weekend_cap) {
        var reg = Math.min(p.hours, 8 * payFriSatSunCount(start, end));
        stubHours = reg;
        wage = r2(reg * p.rate / 100);
        bonus = r2(bonus + p.wage / 100 - wage);
      }
      if (adj) {
        stubHours += adj / 60;
        wage = r2(wage + (adj / 60) * p.rate / 100);
        adjList.push(pf.name + ' +' + payHhmm(adj / 60));
      }
      var vac = r2(wage * PAY_RULES.vacRate);
      var prior = payPriorYtd(pf, runs, start);
      if (prior.late) late.push(pf.name);
      var st = payStub(wage + vac, bonus, {
        eiExempt: !!pf.ei_exempt, cppExempt: !!pf.cpp_exempt, ytdCpp: prior.ytd.cpp, ytdEi: prior.ytd.ei
      });
      var cur = { wage: wage, bonus: bonus, vac: vac, cpp: st.cpp, ei: st.ei, tax: st.tax, net: st.net };
      var ytd = {};
      PAY_YTD_KEYS.forEach(function (k) { ytd[k] = r2(prior.ytd[k] + cur[k]); });
      rows.push({
        profile_id: pf.id, name: pf.name,
        addr: String(pf.address || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
        salary: salaried, hours: stubHours, rate: salaried ? null : p.rate / 100,
        wage: wage, bonus: bonus, vac: vac, gross: st.gross, cpp: st.cpp, ei: st.ei, tax: st.tax, net: st.net,
        tips: p ? tipsFor(p) : 0, ytd: ytd
      });
    });
    var missing = c.rows.filter(function (p) { return p.hours > 0 && !linked[p.id] && !linkedNames[nameKey(p.name)]; })
      .map(function (p) { return p.name; });
    payStubData = { start: start, end: end, rows: rows, missing: missing, late: late, adj: adjList };
    return payStubData;
  }

  async function openPayStubs() {
    if (managerRole !== 'owner') return;
    if (!payrollCache.computed) { toast(t('psNeedLoad')); return; }
    $('psPeriod').textContent = payrollCache.start + ' ~ ' + payrollCache.end;
    $('psChequeDate').value = payrollCache.end;
    $('psTable').innerHTML = '';
    $('psWarn').innerHTML = '';
    setMsg('psMsg');
    openModal('psModal');
    var d = await buildPayStubs();
    if (d) renderPayStubs(d);
  }

  function renderPayStubs(d) {
    var warn = '';
    if (d.missing.length) warn += '<p class="ps-warn">⚠ <b>' + esc(t('psNoProfile')) + '</b> · ' + esc(t('psNoProfileDesc')) + esc(d.missing.join(', ')) + '</p>';
    if (d.late.length) warn += '<p class="ps-warn">⚠ ' + esc(t('psYtdLate')) + esc(d.late.join(', ')) + '</p>';
    if (d.adj && d.adj.length) warn += '<p class="view-desc">📌 ' + esc(t('psAdjAdded')) + esc(d.adj.join(', ')) + '</p>';
    /* 근무시간 확인이 안 됐거나 '틀림'인 직원 (막지는 않고 알림만) */
    var hc = hoursConfCache;
    if (hc && hc.start === d.start && hc.end === d.end && payrollCache.computed) {
      var seen = {}, notOk = [];
      payrollCache.computed.rows.forEach(function (p) {
        if (!(p.hours > 0) || seen[p.name]) return;
        seen[p.name] = true;
        var r = hc.map[p.id];
        if (!r) notOk.push('⏳ ' + p.name);
        else if (r.status !== 'ok') notOk.push('⚠️ ' + p.name + (r.note ? ' (' + r.note + ')' : ''));
      });
      if (notOk.length) warn += '<p class="ps-warn">⚠ ' + esc(t('psHoursUnconfirmed')) + esc(notOk.join(', ')) + '</p>';
    }
    if (!d.rows.length) warn += '<p class="view-desc">' + esc(t('psNoRows')) + '</p>';
    $('psWarn').innerHTML = warn;
    $('psPrint').disabled = $('psFinalize').disabled = !d.rows.length;
    if (!d.rows.length) { $('psTable').innerHTML = ''; return; }
    var cols = ['gross', 'cpp', 'ei', 'tax', 'net', 'tips'], tot = {};
    cols.forEach(function (k) { tot[k] = 0; });
    var html = '<tr><th>' + esc(t('thEmployee')) + '</th><th>' + esc(t('thHours')) + '</th><th>' + esc(t('thWage')) +
      '</th><th>' + esc(t('thBonus')) + '</th><th>' + esc(t('psVac')) + '</th><th>' + esc(t('psGross')) +
      '</th><th>CPP</th><th>EI</th><th>' + esc(t('psTax')) + '</th><th>' + esc(t('psNet')) + '</th><th>' + esc(t('psTipCheque')) + '</th></tr>';
    d.rows.forEach(function (r) {
      cols.forEach(function (k) { tot[k] += r[k]; });
      html += '<tr><td>' + esc(r.name) + '</td><td>' + (r.salary ? esc(t('psSalary')) : payHhmm(r.hours)) + '</td><td>' + payMoney(r.wage) +
        '</td><td>' + payMoney(r.bonus) + '</td><td>' + payMoney(r.vac) + '</td><td>' + payMoney(r.gross) +
        '</td><td>' + payMoney(r.cpp) + '</td><td>' + payMoney(r.ei) + '</td><td>' + payMoney(r.tax) +
        '</td><td><strong>' + payMoney(r.net) + '</strong></td><td>' + payMoney(r.tips) + '</td></tr>';
    });
    html += '<tr class="total"><td>' + esc(t('total')) + '</td><td></td><td></td><td></td><td></td><td>' + payMoney(tot.gross) +
      '</td><td>' + payMoney(tot.cpp) + '</td><td>' + payMoney(tot.ei) + '</td><td>' + payMoney(tot.tax) +
      '</td><td>' + payMoney(tot.net) + '</td><td>' + payMoney(tot.tips) + '</td></tr>';
    $('psTable').innerHTML = html;
  }

  /* ----- 인쇄용 새 탭 (회계사 양식: 직원마다 Letter 1장 = 수표 + 명세서 2장, 이어서 팁 수표) ----- */
  function payStubHtml(r, memo, chequeDate) {
    var y = r.ytd, m = payMoney;
    var ytdGross = y.wage + y.bonus + y.vac;
    var qty = r.salary ? '20:00' : payHhmm(r.hours);
    var first = r.salary
      ? '<tr><td>Salary</td><td>' + qty + '</td><td></td><td>' + m(r.wage) + '</td><td>' + m(y.wage) + '</td></tr>'
      : '<tr><td>Hourly wage</td><td>' + qty + '</td><td>' + r.rate.toFixed(2) + '</td><td>' + m(r.wage) + '</td><td>' + m(y.wage) + '</td></tr>';
    var bonus = (r.bonus || y.bonus) ? '<tr><td>Bonus</td><td></td><td></td><td>' + m(r.bonus) + '</td><td>' + m(y.bonus) + '</td></tr>' : '';
    var ei = !r.salary ? '<tr><td>EI - Employee</td><td></td><td></td><td>-' + m(r.ei) + '</td><td>-' + m(y.ei) + '</td></tr>' : '';
    var ded = r.cpp + r.ei + r.tax, ytdDed = y.cpp + y.ei + y.tax;
    return '<div class="stub">' +
      '<div class="hdr"><span>Employee</span><span>Occupation</span></div>' +
      '<div class="who"><span>' + esc(r.name) + ', ' + esc(r.addr.join(', ')) + '</span>' +
      '<span>' + esc(memo) + '</span><span>Cheque Date: ' + esc(chequeDate) + '</span></div>' +
      '<table>' +
      '<tr class="th"><td>Earnings and Hours</td><td>Qty</td><td>Rate</td><td>Current</td><td>YTD Amount</td></tr>' +
      first + bonus +
      '<tr><td>VacPay-Paid Out</td><td></td><td></td><td>' + m(r.vac) + '</td><td>' + m(y.vac) + '</td></tr>' +
      '<tr class="sum"><td></td><td>' + qty + '</td><td></td><td>' + m(r.gross) + '</td><td>' + m(ytdGross) + '</td></tr>' +
      '<tr class="th gap"><td>Taxes</td><td></td><td></td><td>Current</td><td>YTD Amount</td></tr>' +
      '<tr><td>CPP - Employee</td><td></td><td></td><td>-' + m(r.cpp) + '</td><td>-' + m(y.cpp) + '</td></tr>' +
      ei +
      '<tr><td>Income Tax (Federal + BC)</td><td></td><td></td><td>' + (r.tax ? '-' : '') + m(r.tax) + '</td><td>-' + m(y.tax) + '</td></tr>' +
      '<tr class="sum"><td></td><td></td><td></td><td>-' + m(ded) + '</td><td>-' + m(ytdDed) + '</td></tr>' +
      '<tr class="net"><td>Net Pay</td><td></td><td></td><td>' + m(r.net) + '</td><td>' + m(y.net) + '</td></tr>' +
      '</table>' +
      '<div class="co">' + esc(PAY_COMPANY) + '</div>' +
      '</div>';
  }
  function payChequeHtml(name, addr, amount, memoText, chequeDate) {
    return '<div class="cheque">' +
      '<div class="date">DATE <b>' + chequeDate.replace(/-/g, '').split('').join(' ') + '</b><small>Y Y Y Y M M D D</small></div>' +
      '<div class="amt"><span>******' + amountWords(amount) + '</span><b>**' + payMoney(amount) + '</b></div>' +
      '<div class="payee">' + esc(name) + '<br>' + addr.map(esc).join('<br>') + '</div>' +
      '<div class="memo">MEMO &nbsp; ' + esc(memoText) + '</div>' +
      '</div>';
  }
  var PAY_PRINT_CSS =
    'body{font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;margin:0}' +
    '.screen{max-width:1100px;margin:16px auto;padding:0 16px}' +
    '.screen table{border-collapse:collapse;font-size:12px;width:100%}' +
    '.screen td,.screen th{border:1px solid #bbb;padding:3px 6px;text-align:right}' +
    '.screen td:first-child,.screen th:first-child{text-align:left}' +
    '.btn{padding:8px 14px;font-size:14px;margin:8px 0}' +
    '.page{width:8.5in;height:11in;box-sizing:border-box;padding:.45in .5in;position:relative;page-break-after:always;margin:16px auto;border:1px solid #ddd}' +
    '.cheque{height:3.45in;position:relative;font-size:13px}' +
    '.cheque .date{position:absolute;right:0;top:.35in;font-size:12px}' +
    '.cheque .date b{font-size:15px;letter-spacing:1px;font-weight:normal}' +
    '.cheque .date small{display:block;text-align:right;font-size:8px;letter-spacing:5px}' +
    '.cheque .amt{position:absolute;left:.6in;right:.6in;top:.95in;display:flex;justify-content:space-between;font-size:14px}' +
    '.cheque .amt b{font-weight:normal}' +
    '.cheque .payee{position:absolute;left:.6in;top:1.55in;line-height:1.25}' +
    '.cheque .memo{position:absolute;left:0;top:2.55in;font-size:12px}' +
    '.stub{height:3.5in;font-size:9.5px;position:relative}' +
    '.stub .hdr{display:flex;justify-content:space-between;border-bottom:1px solid #000;width:100%}' +
    '.stub .hdr span:last-child{width:45%}' +
    '.stub .who{display:grid;grid-template-columns:52% 30% 18%}' +
    '.stub table{width:46%;border-collapse:collapse;margin-top:6px}' +
    '.stub td{padding:0 2px;text-align:right} .stub td:first-child{text-align:left}' +
    '.stub tr.th td{border-bottom:1px solid #000} .stub tr.sum td{border-top:1px solid #000}' +
    '.stub tr.gap td{padding-top:8px} .stub tr.net td{padding-top:10px}' +
    '.stub .co{position:absolute;bottom:.15in;left:0}' +
    '.tipstub{position:absolute;left:.5in;bottom:.9in;font-size:13px;line-height:1.6}' +
    '.tipstub .amt{display:inline-block;min-width:1.6in;text-align:right;margin-left:.6in}' +
    '@media print{.screen{display:none} .page{margin:0;border:0} @page{size:letter;margin:0}}';

  function payPrintDoc(d, chequeDate) {
    var memo = 'Pay Period: ' + d.start + ' - ' + d.end;
    var pages = d.rows.map(function (r) {
      return '<section class="page">' + payChequeHtml(r.name, r.addr, r.net, memo, chequeDate) +
        payStubHtml(r, memo, chequeDate) + payStubHtml(r, memo, chequeDate) + '</section>';
    }).join('');
    var tipPages = d.rows.filter(function (r) { return r.tips > 0; }).map(function (r) {
      /* 아래쪽 보관용 칸: 날짜 · tip · 이름 $ 금액 (구글시트 팁 수표와 같은 배치) */
      var keep = '<div class="tipstub">' + esc(chequeDate) + '<br>tip ' + esc(d.start) + ' - ' + esc(d.end) +
        '<br>' + esc(r.name) + '<span class="amt">$ ' + payMoney(r.tips) + '</span></div>';
      return '<section class="page">' + payChequeHtml(r.name, r.addr, r.tips, 'tip ' + d.start + ' - ' + d.end, chequeDate) + keep + '</section>';
    }).join('');
    var tot = { gross: 0, cpp: 0, ei: 0, tax: 0, net: 0, tips: 0 };
    var summary = d.rows.map(function (r) {
      Object.keys(tot).forEach(function (k) { tot[k] += r[k]; });
      return '<tr><td>' + esc(r.name) + '</td><td>' + (r.salary ? 'salary' : payHhmm(r.hours)) + '</td><td>' + payMoney(r.wage) +
        '</td><td>' + payMoney(r.bonus) + '</td><td>' + payMoney(r.vac) + '</td><td>' + payMoney(r.gross) + '</td><td>' + payMoney(r.cpp) +
        '</td><td>' + payMoney(r.ei) + '</td><td>' + payMoney(r.tax) + '</td><td><b>' + payMoney(r.net) + '</b></td><td>' + payMoney(r.tips) + '</td></tr>';
    }).join('');
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Payroll ' + d.start + ' to ' + d.end + '</title>' +
      '<style>' + PAY_PRINT_CSS + '</style></head><body>' +
      '<div class="screen"><h2>Payroll ' + d.start + ' – ' + d.end + '</h2>' +
      '<p>Cheque date ' + esc(chequeDate) + '. Print = pay cheque + 2 stubs per employee, then tip cheques.</p>' +
      '<button class="btn" onclick="window.print()">Print</button>' +
      '<table><tr><th>Employee</th><th>Hours</th><th>Wage</th><th>Bonus</th><th>Vac 4%</th><th>Gross</th><th>CPP</th><th>EI</th><th>Tax</th><th>Net (cheque)</th><th>Tips (tip cheque)</th></tr>' +
      summary +
      '<tr><th>Total</th><th></th><th></th><th></th><th></th><th>' + payMoney(tot.gross) + '</th><th>' + payMoney(tot.cpp) + '</th><th>' + payMoney(tot.ei) +
      '</th><th>' + payMoney(tot.tax) + '</th><th>' + payMoney(tot.net) + '</th><th>' + payMoney(tot.tips) + '</th></tr></table></div>' +
      pages + tipPages + '</body></html>';
  }

  function openPayStubPrint() {
    var d = payStubData;
    if (!d || !d.rows.length) return;
    var w = window.open('', '_blank');
    if (!w) { setMsg('psMsg', t('psPopup')); return; }
    w.document.open();
    w.document.write(payPrintDoc(d, $('psChequeDate').value || d.end));
    w.document.close();
  }

  async function finalizePayStubs() {
    var d = payStubData;
    if (!d || !d.rows.length || managerRole !== 'owner') return;
    if (!(await appConfirm(t('psConfirm')))) return;
    var rows = d.rows.map(function (r) {
      return { profile_id: r.profile_id, data: {
        name: r.name, salary: r.salary, hours: r.hours, rate: r.rate,
        wage: r.wage, bonus: r.bonus, vac: r.vac, gross: r.gross,
        cpp: r.cpp, ei: r.ei, tax: r.tax, net: r.net, tips: r.tips, ytd: r.ytd
      } };
    });
    var ok = await mgrRpcSafe('admin_save_payroll_run', {
      p_start: d.start, p_end: d.end, p_cheque_date: $('psChequeDate').value || d.end, p_rows: rows
    });
    if (!ok) { setMsg('psMsg', t('saveFail')); return; }
    setMsg('psMsg', t('psSaved'), true);
  }

  /* ---------- 비밀번호 관리 (오너 전용: 조회 + 변경) ---------- */
  async function getSetting(key) {
    /* 값이 비어 있어도 null이 오므로 mgrRpc(세션 만료 알림) 대신 rpc 그대로 */
    return (await rpcSafe('view_secret', { p_token: mgrToken, p_key: key })) || '';
  }

  async function loadPwManager() {
    if (managerRole !== 'owner') return;
    /* 현재 비밀번호는 보기 버튼을 눌러야 표시됨 */
    $('viewScreenPw').value = '';
    $('viewOwnerPw').value = '';
    $('viewMasterPin').value = '';
    ['showScreenPwBtn', 'showOwnerPwBtn', 'showMasterPinBtn'].forEach(function (id) {
      var b = $(id);
      if (b) { b.textContent = t('show'); }
    });
    ['viewScreenPw', 'viewOwnerPw', 'viewMasterPin'].forEach(function (id) {
      var w = $(id).closest('.pw-wrap');
      if (w) w.classList.add('hidden');
    });
    $('viewOwnerUser').value = await getSetting('owner_username');
    renderManagerList();
    renderStaffPinList();
  }

  /* 보기 버튼: 현재 시스템 비밀번호 표시/숨기기 */
  function bindPwViewer(btnId, key, inputId) {
    var btn = $(btnId);
    if (!btn) return;
    btn.addEventListener('click', async function () {
      var inp = $(inputId);
      var wrap = inp.closest('.pw-wrap');
      if (inp.value) {
        inp.value = ''; inp.type = 'password';
        wrap.classList.add('hidden');
        btn.textContent = t('show');
      } else {
        inp.value = await getSetting(key);
        wrap.classList.remove('hidden');
        btn.textContent = t('hide');
      }
    });
  }

  /* change_secret: false는 세션 문제 외에 허용 안 된 키일 때도 오므로 rpc 그대로 (세션 만료 알림 없음) */
  function changeSecret(key, value) {
    return rpcSafe('change_secret', { p_token: mgrToken, p_key: key, p_value: value });
  }

  async function saveOwnerUsername() {
    var msg = setMsg('pinMsg');
    var user = $('viewOwnerUser').value.trim();
    if (!user) { msg.textContent = t('needUsername'); return; }
    if (!(await changeSecret('owner_username', user))) { msg.textContent = t('saveFail'); return; }
    setMsg(msg, t('pwChanged'), true);
  }

  function renderStaffPinList() {
    var list = employees.filter(function (e) { return e.active !== false; });
    var html = '';
    list.forEach(function (e) {
      var iid = 'staffPin_' + e.id;
      html += '<div class="staff-pin-row"><span class="grow">' + esc(e.name) + '</span>' +
        '<span class="pw-wrap"><input type="password" id="' + iid + '" maxlength="8" inputmode="numeric" autocomplete="new-password" value="' +
        esc(e.pin || '') + '" placeholder="' + esc(t('empPinPh') || '') + '">' +
        '<button type="button" class="pw-eye" data-eye-for="' + iid + '" tabindex="-1" aria-label="show">👁</button></span>' +
        '<button class="btn btn-chip" data-save-pin="' + e.id + '">' + esc(t('save')) + '</button></div>';
    });
    $('staffPinList').innerHTML = html || '<p class="view-desc">' + esc(t('noShifts')) + '</p>';
    $('staffPinList').querySelectorAll('[data-save-pin]').forEach(function (btn) {
      btn.addEventListener('click', function () { saveStaffPin(btn.getAttribute('data-save-pin')); });
    });
  }

  async function saveStaffPin(empId) {
    var inp = $('staffPin_' + empId);
    var msg = setMsg('staffPinMsg');
    var pin = inp.value.trim();
    if (pin && !validPin(pin)) { msg.textContent = t('badPin'); return; }
    var ok = await mgrRpcSafe('admin_set_pin', { p_emp: empId, p_pin: pin });
    if (!ok) { msg.textContent = t('saveFail'); return; }
    var emp = empById(empId);
    if (emp) { emp.pin = pin || null; emp.has_pin = !!pin; }
    setMsg(msg, t('pwChanged'), true);
  }

  async function changePw(key, newId, new2Id, msgId) {
    var np = $(newId).value.trim(), np2 = $(new2Id).value.trim();
    var msg = setMsg(msgId);
    if (np.length < 4) { msg.textContent = t('pwShort'); return; }
    if (np !== np2) { msg.textContent = t('pwMismatch'); return; }
    if (!(await changeSecret(key, np))) { msg.textContent = t('changeFail'); return; }
    $(newId).value = ''; $(new2Id).value = '';
    setMsg(msg, t('pwChanged'), true);
    loadPwManager();
  }

  function changeOwnerPassword() {
    changePw('manager_pin', 'newPin', 'newPin2', 'pinMsg');
  }

  /* 마스터 PIN 변경 (오너 전용; 모든 직원 기록·수정 게이트 통과용) */
  async function changeMasterPin() {
    var np = $('newMasterPin').value.trim();
    var msg = setMsg('masterPinMsg');
    if (!validPin(np)) { msg.textContent = t('badPin'); return; }
    if (!(await changeSecret('master_pin', np))) { msg.textContent = t('changeFail'); return; }
    $('newMasterPin').value = '';
    setMsg(msg, t('pwChanged'), true);
    loadPwManager();
  }

  /* ---------- 관리자 권한 계정 관리 (오너 전용, 여러 명 가능) ---------- */
  function mgrRowHtml(m, isPending) {
    var pwId = 'mgrPw_' + m.id, emId = 'mgrEmail_' + m.id;
    var h = '<div class="mgr-card">';
    if (isPending) {
      h += '<div class="mgr-name">' + esc(m.username) + '</div>';
    } else if (managerRole === 'owner') {
      /* 평소에는 아이디만 표시; 오너만 눌러서 이메일·비밀번호·저장·삭제 펼칠 수 있음 (Jo 요청 2026-10-20) */
      h += '<div class="mgr-name mgr-toggle" data-toggle-mgr="' + m.id + '">' +
        esc(m.username) + '<span class="mgr-chev">▸</span></div>' +
        '<div class="mgr-body" id="mgrBody_' + m.id + '" hidden>';
    } else {
      /* 오너가 아닌 세션에서는 아이디만 보이고 상세는 펼칠 수 없음 */
      h += '<div class="mgr-name">' + esc(m.username) + '</div><div>';
    }
    if (isPending) {
      if (m.email) h += '<div class="muted small">' + esc(m.email) + '</div>';
      h += '<div class="btn-row"><button class="btn btn-chip" data-approve-mgr="' + m.id + '">' +
        esc(t('approve')) + '</button>' +
        '<button class="btn btn-chip btn-danger" data-del-mgr="' + m.id + '" data-username="' +
        esc(m.username) + '">' + esc(t('reject')) + '</button></div>';
    } else {
      h += '<label class="mgr-field"><span>' + esc(t('email')) + '</span>' +
        '<input type="email" id="' + emId + '" autocomplete="off" value="' +
        esc(m.email || '') + '" placeholder="' + esc(t('mgrEmailPh')) + '"></label>' +
        '<label class="mgr-field"><span>' + esc(t('password')) + '</span>' +
        '<span class="pw-wrap"><input type="password" id="' + pwId + '" autocomplete="new-password" value="" placeholder="' + esc(t('mgrPwEditPh')) + '">' +
        '<button type="button" class="pw-eye" data-eye-for="' + pwId +
        '" tabindex="-1" aria-label="show">👁</button></span></label>' +
        '<div class="btn-row"><button class="btn btn-chip" data-save-mgr="' + m.id + '">' +
        esc(t('save')) + '</button>' +
        '<button class="btn btn-chip btn-danger" data-del-mgr="' + m.id + '" data-username="' +
        esc(m.username) + '">' + esc(t('del')) + '</button></div></div>';
    }
    return h + '</div>';
  }

  async function renderManagerList() {
    var box = $('managerList');
    $('mgrMsg').className = 'msg'; /* 직전 저장 메시지 글자는 그대로 둠 */
    var rows = await mgrRpcSafe('admin_managers', {});
    if (!rows) { box.innerHTML = '<p class="msg">' + esc(t('loadFail')) + '</p>'; return; }
    var pending = rows.filter(function (m) { return !m.active; });
    var active = rows.filter(function (m) { return m.active; });
    var html = '';
    if (pending.length) {
      html += '<h4 class="mgr-sub">' + esc(t('pendingTitle')) + ' (' + pending.length + ')</h4>';
      pending.forEach(function (m) { html += mgrRowHtml(m, true); });
    }
    if (active.length) {
      if (pending.length) html += '<h4 class="mgr-sub">' + esc(t('mgrAcctTitle')) + '</h4>';
      active.forEach(function (m) { html += mgrRowHtml(m, false); });
    }
    box.innerHTML = html || '<p class="view-desc">' + esc(t('noManagers')) + '</p>';
  }

  /* 매니저 비밀번호 규칙: 8자 이상 + 대문자 + 특수문자 */
  function validManagerPw(pw) {
    return pw.length >= 8 && /[A-Z]/.test(pw) && /[^A-Za-z0-9]/.test(pw);
  }

  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

  async function addManager() {
    var user = $('newMgrUser').value.trim();
    var email = $('newMgrEmail').value.trim();
    var pw = $('newMgrPw').value.trim();
    var msg = setMsg('mgrMsg');
    if (!user) { msg.textContent = t('needUsername'); return; }
    if (email && !validEmail(email)) { msg.textContent = t('badEmail'); return; }
    if (!validManagerPw(pw)) { msg.textContent = t('mgrPwRule'); return; }
    var r = await mgrRpcSafe('admin_add_manager', { p_username: user, p_email: email, p_password: pw });
    if (!r || !r.ok) {
      msg.textContent = (r && r.dup) ? t('mgrUserExists') : t('saveFail');
      return;
    }
    $('newMgrUser').value = ''; $('newMgrEmail').value = ''; $('newMgrPw').value = '';
    setMsg(msg, t('pwChanged'), true);
    renderManagerList();
  }

  /* 관리자 계정 저장: 이메일 + (입력된 경우만) 비밀번호 변경 */
  async function saveManager(id) {
    var pwInp = $('mgrPw_' + id);
    var emInp = $('mgrEmail_' + id);
    var msg = setMsg('mgrMsg');
    var pw = pwInp.value.trim();
    var email = emInp.value.trim();
    if (pw && !validManagerPw(pw)) { msg.textContent = t('mgrPwRule'); return; }
    if (email && !validEmail(email)) { msg.textContent = t('badEmail'); return; }
    var ok = await mgrRpcSafe('admin_update_manager', { p_id: id, p_email: email, p_password: pw });
    if (!ok) { msg.textContent = t('saveFail'); return; }
    setMsg(msg, t('pwChanged'), true);
    renderManagerList();
  }

  async function approveManager(id) {
    var ok = await mgrRpcSafe('admin_set_manager_active', { p_id: id, p_active: true });
    if (!ok) { setMsg('mgrMsg', t('saveFail')); return; }
    setMsg('mgrMsg', t('approved'), true);
    renderManagerList();
  }

  async function delManager(id, username) {
    if (!confirm(t('confirmDelMgr') + '\n' + username)) return;
    var ok = await mgrRpcSafe('admin_delete_manager', { p_id: id });
    if (!ok) { setMsg('mgrMsg', t('delFail')); return; }
    renderManagerList();
  }

  function changeScreenPassword() {
    changePw('screen_password', 'newScreenPw', 'newScreenPw2', 'screenPwMsg');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
