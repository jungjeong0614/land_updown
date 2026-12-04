# 사용자 의견 기능 (개발 전용)
- main 변경 및 운영/Preview 배포 금지. dev 자동 배포는 vercel.json에서 차단.
- Supabase 개발 프로젝트에 db/feedback.sql 적용 후 Vercel 서버 환경변수 설정: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, FEEDBACK_SESSION_SECRET (32자 이상 무작위), FEEDBACK_ADMIN_PASSWORD (관리자 지정값, 저장소에 기록 금지).
- 관리자 PIN 4자리는 취약하므로 운영 전 긴 비밀번호 또는 추가 인증 권장. 로그인 횟수는 IP 5회/시간, 전체 15회/시간 제한(공유 잠금 가능), 세션 2시간.
- 익명 의견과 접수경로/클릭/기기 유형을 저장. 제한용 IP HMAC은 별도 테이블에 저장하고 주기적으로 삭제. 운영 전 개인정보 안내 및 보존 기간 확정.
- 구현: 사용자 팝업/상단 버튼, 서버 저장, 로그인, 목록/메모/처리 상태, 페이지별 CSV. 관리자 통계 카드는 후속 구현.
- 실제 Supabase 연결 및 브라우저/통합 테스트는 아직 수행하지 않음. 운영 DB와 개발 DB를 분리하고 검증 후 승인된 배포만 실행.
