# 호출별 측정

Wall은 ps 사전 조회와 HTTP 호출 경과다. tok/s는 eval_duration 기준이다. GPU 적재 바이트는 Ollama ps이며 프로세스 표본은 호출 직후 동명의 전체 PID/작업집합 MiB다. 원자료의 프로세스 피크는 프로세스 수명 전체의 피크다.

| 조건 | 단계 | 출력 토큰 | Wall 초 | 종료 | tok/s | GPU 적재 B | 러너 PID / MiB |
|---|---|---:|---:|---|---:|---:|---|
| A-motive-direct | design | 263 | 14.76 | stop | 18.94 | 409741556 | 35104 / 8485 |
| A-motive-direct | repair | 27 | 2.12 | stop | 18.58 | 409741556 | 35104 / 8524 |
| A-motive-direct | display | 250 | 16.20 | stop | 16.74 | 409741556 | 35104 / 8501 |
| C-partial-direct | design | 264 | 14.95 | stop | 19.39 | 409741556 | 35104 / 9069 |
| C-partial-direct | repair | 26 | 2.00 | stop | 18.24 | 409741556 | 35104 / 9109 |
| C-partial-direct | display | 284 | 18.09 | stop | 17.00 | 409741556 | 35104 / 9100 |
| A-motive-guided | design | 251 | 29.10 | stop | 16.84 | 409741556 | 35104 / 8372 |
| A-motive-guided | repair | 27 | 2.50 | stop | 18.25 | 409741556 | 35104 / 8419 |
| A-motive-guided | display | 302 | 21.47 | stop | 15.45 | 409741556 | 35104 / 8468 |
| A-partial-guided | design | 242 | 13.46 | stop | 18.98 | 409741556 | 35104 / 8678 |
| A-partial-guided | repair | 27 | 1.91 | stop | 20.73 | 409741556 | 35104 / 8725 |
| A-partial-guided | display | 259 | 17.08 | stop | 16.47 | 409741556 | 35104 / 8714 |
| B-motive-direct | design | 242 | 13.99 | stop | 18.38 | 409741556 | 35104 / 8751 |
| B-motive-direct | repair | 28 | 1.86 | stop | 21.60 | 409741556 | 35104 / 8788 |
| B-motive-direct | display | 318 | 19.43 | stop | 17.22 | 409741556 | 35104 / 8818 |
| C-motive-guided | design | 265 | 15.87 | stop | 18.42 | 409741556 | 35104 / 8991 |
| C-motive-guided | repair | 37 | 2.35 | stop | 21.22 | 409741556 | 35104 / 9034 |
| C-motive-guided | display | 261 | 16.05 | stop | 17.86 | 409741556 | 35104 / 9018 |
| B-partial-direct | design | 241 | 13.92 | stop | 18.42 | 409741556 | 35104 / 8977 |
| B-partial-direct | repair | 27 | 1.92 | stop | 19.95 | 409741556 | 35104 / 9014 |
| B-partial-direct | display | 254 | 14.67 | stop | 18.54 | 409741556 | 35104 / 8994 |
| A-partial-direct | design | 255 | 15.76 | stop | 18.23 | 409741556 | 35104 / 8567 |
| A-partial-direct | repair | 27 | 1.88 | stop | 20.56 | 409741556 | 35104 / 8611 |
| A-partial-direct | display | 271 | 17.33 | stop | 17.40 | 409741556 | 35104 / 8656 |
| C-partial-guided | design | 248 | 14.53 | stop | 17.79 | 409741556 | 35104 / 9122 |
| C-partial-guided | repair | 26 | 1.74 | stop | 22.91 | 409741556 | 35104 / 9164 |
| C-partial-guided | display | 291 | 17.98 | stop | 17.42 | 409741556 | 35104 / 9149 |
| C-motive-direct | design | 254 | 13.76 | stop | 19.75 | 409741556 | 35104 / 9029 |
| C-motive-direct | repair | 27 | 2.07 | stop | 18.04 | 409741556 | 35104 / 9069 |
| C-motive-direct | display | 310 | 20.08 | stop | 16.33 | 409741556 | 35104 / 9054 |
| B-partial-guided | design | 261 | 14.79 | stop | 19.00 | 409741556 | 35104 / 8911 |
| B-partial-guided | repair | 27 | 1.84 | stop | 21.96 | 409741556 | 35104 / 8950 |
| B-partial-guided | display | 308 | 20.71 | stop | 15.66 | 409741556 | 35104 / 8981 |
| B-motive-guided | design | 264 | 14.30 | stop | 19.10 | 409741556 | 35104 / 8838 |
| B-motive-guided | repair | 38 | 2.35 | stop | 21.88 | 409741556 | 35104 / 8877 |
| B-motive-guided | display | 290 | 17.82 | stop | 17.32 | 409741556 | 35104 / 8861 |
