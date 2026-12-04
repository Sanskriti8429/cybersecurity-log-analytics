# Cybersecurity Log Analytics

A Big Data platform that ingests security logs as a stream, stores them durably, and detects brute-force logins and port scans at scale with Apache Spark. It compares rule-based and machine learning detection, batch and streaming processing, and how the system scales, and shows the alerts on an interactive web dashboard.

![Dashboard demo](docs/demo.gif)

## Overview

Servers and firewalls write millions of log lines a day, far more than one machine or one analyst can review. This project builds the whole pipeline end to end:

1. **Generate** logs: a labelled synthetic generator, real attacks from a Kali Linux lab (Hydra and Nmap), and the public CICIDS2017 dataset.
2. **Stream** them through Kafka and **store** them in HDFS.
3. **Detect** attacks with Spark: threshold rules (batch and streaming) and a Random Forest model (MLlib).
4. **Save** the alerts in MongoDB and **show** them on a dashboard.
5. **Measure** it all against ground-truth labels: precision, recall, F1, latency and scalability.

## Architecture

![Architecture](docs/images/architecture.png)

Kafka feeds two paths. The **hot path** (Spark Structured Streaming) raises alerts within seconds. The **cold path** stores logs in HDFS first and processes them in batch, which is what the evaluation and the ML training use. Both write detections to MongoDB.

## Dashboard

The dashboard is a static web page (`dashboard/`) served by a small Python server that reads alerts live from MongoDB. It needs no internet connection and has no external libraries.

![Overview](docs/images/overview.png)

- **Overview:** a plain-language summary, four headline numbers, and an attack timeline with one row per attacker and one bubble per alert. Filter by risk, rule or IP. **Replay attack** replays the alerts in order.
- **Attackers:** every flagged IP, sortable, with its pattern over time. Clicking an IP opens a panel that explains in plain words how dangerous it is.
- **Detection rules:** the four rules and a switch that shows what changes when Rules B and C are added to Rule A.
- **Rules vs ML:** model quality and a head-to-head precision and recall comparison for each attack type.
- **Pipeline:** an animated, clickable diagram of how a log line travels to the dashboard.
- **Experiments:** the scalability and batch-vs-streaming results.

![Attacker detail](docs/images/attacker_detail.png)

| | |
|---|---|
| ![Detection rules](docs/images/detection.png) | ![Rules vs ML](docs/images/ml.png) |
| ![Pipeline](docs/images/pipeline.png) | ![Experiments](docs/images/experiments.png) |

> The screenshots and the GIF are regenerated from your own data with `python docs/capture_demo.py` while the dashboard is running.

## Detection

| Rule | Logic | Catches |
|---|---|---|
| A | 10+ failed logins from one IP in 60 s | Fast brute force |
| B | 20+ failed logins from one IP in 10 min | Slow brute force |
| C | 20+ failures on one account from 5+ IPs in 60 s | Distributed attacks |
| Port scan | 15+ distinct ports from one IP in a window | Reconnaissance |

The ML detector is a Spark MLlib Random Forest (100 trees, 13 attack types) trained on about 2.83 million CICIDS2017 flows.

## Results

All numbers come from the scripts in `spark_jobs/`.

**Brute force, synthetic data (A + B + C combined)**

| TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|
| 860 | 20 | 42 | 0.977 | 0.953 | 0.965 |

Rule A alone had a recall of 66.5% and missed every slow and distributed attack (0 of 301). Adding Rules B and C raised recall to 95.3% for 9 more false alarms.

**Port scan window size (synthetic data)**

| Window | Precision | Recall | Attackers found |
|---|---|---|---|
| 1 min, slide 10 s | 1.000 | 0.897 | 5 of 7 |
| 5 min, slide 30 s | 1.000 | 1.000 | 7 of 7 |

**Real attacks from the Kali lab:** Hydra SSH brute force (301 passwords) was flagged by Rule A in all three windows and by Rule B. Nmap `-sT` over ports 1 to 1000 was flagged by the port-scan rule.

**Port-scan threshold sweep (CICIDS2017, one real scanner against 17,004 benign IPs):** no threshold separates them. The scanner peaked at 999 ports/min while the busiest benign host reached 1,894. A threshold of 15 caught the scanner but flagged 447 benign IPs; a threshold of 1000 missed the scanner.

**Machine learning (CICIDS2017)**

| Model | Accuracy | Weighted F1 | Macro F1 |
|---|---|---|---|
| Baseline | 0.985 | 0.984 | 0.665 |
| Class-weighted | 0.972 | 0.979 | 0.732 |

**Rules vs ML, per attacker IP**

| Attack | Method | Precision | Recall |
|---|---|---|---|
| Port scan | Rule | 0.005 | 1.000 |
| Port scan | ML | 0.500 | 1.000 |
| SSH Patator | Rule | 0.500 | 1.000 |
| SSH Patator | ML | 0.167 | 1.000 |
| FTP Patator | Rule | 0.500 | 1.000 |
| FTP Patator | ML | 1.000 | 1.000 |

**Batch vs streaming latency**

| Metric | Batch | Streaming |
|---|---|---|
| Time to first alert | 71.16 s | 5.40 s (mean) |

**Scalability (2.83M rows, rule-style aggregation)**

| Workers | Cores | Time |
|---|---|---|
| 1 | 2 | 9.55 s |
| 2 | 4 | 11.79 s |
| 3 | 6 | 16.12 s |

### Limitations

- **Scalability:** only one data size (2.83M rows) was tested, on one laptop where every worker shares the same hardware. More workers were slower here, most likely because coordination cost outweighs the gain on data this small. A speed-up would need larger data or separate machines.
- **Batch vs streaming:** the two timings cover different spans. Batch covers the whole pipeline (produce, Kafka, HDFS, rules); streaming covers Kafka arrival to the MongoDB write. Treat the gap as indicative, not like-for-like.
- **Rules vs ML:** each CICIDS2017 attack type has a single real attacker IP, so recall is always 1.0 and precision rests on very few flagged IPs.

## Tech Stack

- **Ingestion:** Apache Kafka
- **Storage:** Hadoop HDFS (1 NameNode, 2 DataNodes, replication 2)
- **Processing:** Apache Spark, PySpark, Spark Structured Streaming, Spark MLlib
- **Results store:** MongoDB
- **Dashboard:** HTML, CSS and JavaScript, served by a small Python server
- **Attack simulation:** Kali Linux (Nmap, Hydra)
- **Infrastructure:** Docker, Docker Compose
- **Language:** Python

## Repository Structure

```
docker/        Docker Compose files and service configuration
ingestion/     Log generators and Kafka producers
spark_jobs/    Batch, streaming, ML and evaluation jobs
dashboard/     Web dashboard (index.html, style.css, charts.js, pages.js, app.js,
               results.json) and serve.py
lab/           Kali and SSH target lab setup
data/          Sample data (large files are git-ignored)
experiments/   Benchmarks and evaluation scripts
docs/          Screenshots, demo GIF, architecture diagram, capture script
```

## Run the demo

Start the stack from `docker/`:

```
docker compose up -d
```

Send logs into Kafka, then run Spark jobs inside the Spark container, for example:

```
python ingestion/kafka_producer.py

docker exec -it spark-master /opt/spark/bin/spark-submit \
  --master spark://spark-master:7077 \
  --packages org.apache.spark:spark-sql-kafka-0-10_2.12:3.5.3 \
  --conf spark.jars.ivy=/tmp/.ivy --conf spark.hadoop.dfs.replication=2 \
  --py-files /opt/spark-jobs/parse_logs.py \
  /opt/spark-jobs/kafka_to_hdfs.py
```

The other jobs run the same way, with a different script name: `detect_brute_force.py`, `evaluate_rules_v2.py`, `stream_brute_force_mongo.py`, `train_rf.py`, `compare_rules_vs_ml.py`, `benchmark_scalability.py`, `measure_streaming_latency.py`. Spark jobs must run inside the container, because the HDFS host name `namenode` only exists inside Docker's network.

Then start the dashboard and open <http://localhost:8000>:

```
python dashboard/serve.py
```

Useful pages: Spark at <http://localhost:8080> and HDFS at <http://localhost:9870>. MongoDB is on port 27018.

## Roadmap

### Foundation
- [x] Repository created
- [x] README, `.gitignore` and `requirements.txt`

### Infrastructure
- [x] MongoDB
- [x] Kafka
- [x] Spark cluster (master and workers)
- [x] HDFS (namenode and datanodes)
- [x] Full stack verified end to end

### Data
- [x] Synthetic log generator
- [x] Attack simulation with Kali tools
- [x] Public labeled datasets integrated
- [x] Kafka ingestion and HDFS storage

### Detection
- [x] Rule-based detection (batch)
- [x] Rule-based detection (streaming)
- [x] ML-based detection
- [x] Alert storage in MongoDB

### Evaluation
- [x] Scalability benchmarks
- [x] Batch vs streaming comparison
- [x] Rule-based vs ML comparison
- [x] Reproducible experiment results

### Dashboard
- [x] Live alerts and threat overview
- [x] Attack trends and top sources

### Research
- [ ] Literature review (20 papers)
- [ ] Research gap and objectives
- [ ] Paper draft
