# Draw 그린 화면 전송

중계 연결은 같은 RUNNERS 계정의 기기를 찾고 요청과 답을 전달한다. WebRTC 데이터 채널은 두 기기가 직접 파일을 보내 중계 부하를 줄인다. 각 기기는 고유한 deviceId로 wss://server.system.runners.im/api/relay 에 DRAW로 붙는다. 컴퓨터는 host, 휴대폰은 viewer다. 요청과 답은 relay-core의 ask를 쓴다.

## 목록과 지운 기록

- capture.list {after?}는 {items,deleted,more}를 돌려준다. 두 배열을 합쳐 id 오름차순으로 최대 100개다. more가 참이면 두 배열의 마지막 id 중 큰 값을 after로 넣는다. 기기마다 처음부터 읽어 지운 기록을 먼저 적용한다.
- items 원소는 {id,name,bytes,sha256,takenAt,takenBy,hasNote}다. id는 소문자 UUID, name은 경로 없는 png 이름, bytes는 사진 바이트 수, sha256은 사진 내용의 소문자 16진수 해시다. takenAt은 촬영 시각(1970년부터 밀리초), takenBy는 원래 컴퓨터 이름, hasNote는 메모 유무다.
- capture.added {item}은 직접 찍은 기기만 보낸다. 상대는 목록을 다시 읽는다.
- capture.deleted {id,deletedAt}은 모든 기기가 처리한다. deleted 배열 원소도 같은 형태이고 시각 단위는 밀리초다. 복원 시 새 id를 쓴다. 지운 기록은 90일 보관한다. 오랫동안 접속하지 않은 기기는 마지막 접속 이전 파일을 배포하지 않는다.

## 파일

capture.rtc {phase,description}으로 받는 기기가 offer를 보내고 보내는 기기가 answer로 답한다. 양쪽은 연결 후보를 모아 description에 담는다. 채널 이름은 capture이며 순서 보장과 신뢰 전송을 켠다. 요청은 {request,name:"capture.get",args}, 답은 {request,result}로 JSON 문자열이다. request는 요청 번호다. 15초 안에 열리지 않으면 같은 capture.get을 중계로 요청한다.

capture.get {id,part,seq}에서 part는 png 또는 md, seq는 0부터다. 답은 {seq,total,data,sha256}이다. 원본을 122880바이트씩 나눠 각각 base64로 바꾼다. total은 조각 수, sha256은 해당 파일 전체 값이다. 중계 전송은 조각마다 200밀리초 이상 띄운다. 끊긴 경우 다음 번호부터 요청한다. 끝나면 전체 해시와 사진 목록의 해시를 확인한다.
