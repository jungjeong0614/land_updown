# 앱인토스 테스트 초안 (land-updown)
기존 웹사이트와 분리한 개발용 프로젝트. 운영 배포 및 토스 출시 미승인. SDK 3.x, TDS.
- Node 22+, npm install, npm test, npm run build. 생성된 .ait를 콘솔에서 테스트.
- 데이터 로더·평형 기준·시장 리포트는 저장소의 기존 파일에서 빌드할 때 복사/변환한다. 실제 원본 데이터 약 13MB를 포함한다. 외부 서버 CORS 변경 없음. 원본 갱신 이후 앱 번들도 재빌드해야 한다.
- 웹 광고·외부 단지 링크·CSV·의견 DB 연동은 테스트에서 제외. 지역 선택은 단일 시군구 또는 전체. 전체/단지별 보기에서 단지별은 최고 상승률 면적만 표시. UI 승인 및 토스 검수, 실제 기기 테스트 전 출시 금지.
- GA4: 테스트 버전은 수집하지 않음. 출시 전 개인정보 동의와 플랫폼 정책 확인 후 기존 search/select_area/select_result_view/view_market_report 이벤트 재사용 및 source_platform=toss 구분 검토. GA4 맞춤 측정기준 및 admin 연계는 실제 수집 구현 시 별도 안내.
- 콘솔 등록 로고는 콘솔에서 관리. 앱 설정명 land-updown.
