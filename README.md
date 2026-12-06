# Cybersecurity Log Analytics

Detects brute-force logins and port scans in large volumes of security logs using Apache Spark, and compares rule-based and machine learning detection, batch and streaming processing, and how the system scales.

![Dashboard demo](docs/demo.gif)

## How it works

Logs come from a labelled generator, real attacks from a Kali lab, and the public CICIDS2017 dataset. Kafka carries them to Spark, which detects attacks, saves alerts in MongoDB and shows them on a web dashboard. Ground-truth labels let every detector be scored.

```mermaid
flowchart LR
    subgraph SRC["Sources"]
        K["Kali lab<br/>Hydra and Nmap"]
        G["Log generator<br/>auth and firewall"]
        C["CICIDS2017<br/>public dataset"]
    end

    P["Kafka producers"]
    KB[("Kafka<br/>topics")]
    H[("HDFS<br/>raw logs")]

    subgraph SPARK["Apache Spark"]
        SS["Structured Streaming<br/>hot path"]
        SB["Batch jobs<br/>cold path"]
        ML["MLlib<br/>Random Forest"]
    end

    D{{"Detection<br/>rules A, B, C, port scan + ML"}}
    M[("MongoDB<br/>alerts")]
    W["Web dashboard"]

    K --> P
    G --> P
    P --> KB
    KB -->|live| SS
    KB -->|archive| H
    C --> H
    H --> SB
    H --> ML
    SS --> D
    SB --> D
    ML --> D
    D --> M
    M --> W

    AN(["Security analyst"]) -.-> W
    RS(["Researcher"]) -.-> SB
    OP(["Operator"]) -.-> KB

    classDef src fill:#d1fae5,stroke:#059669,color:#064e3b
    classDef bus fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef store fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef proc fill:#fce7f3,stroke:#db2777,color:#831843
    classDef det fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef out fill:#ffe4e6,stroke:#e11d48,color:#881337
    classDef actor fill:#ffffff,stroke:#64748b,color:#0f172a,stroke-dasharray: 4 3
    class K,G,C src
    class P,KB bus
    class H store
    class SS,SB,ML proc
    class D det
    class M,W out
    class AN,RS,OP actor
```

Kafka feeds two paths: a **hot path** (Spark Structured Streaming) that raises alerts within seconds, and a **cold path** that stores logs in HDFS first and processes them in batch. Batch is used for evaluation and ML training.

## Detection

| Rule | Triggers when | Catches |
|---|---|---|
| A | 10+ failed logins from one IP in 60 s | Fast brute force |
| B | 20+ failed logins from one IP in 10 min | Slow brute force |
| C | 20+ failures on one account from 5+ IPs in 60 s | Distributed attacks |
| Port scan | 15+ distinct ports from one IP in a window | Reconnaissance |

The ML detector is a Spark MLlib Random Forest trained on about 2.83 million CICIDS2017 flows.

## Dashboard

A single-page web app served by a small Python server that reads alerts live from MongoDB. No internet connection or external libraries needed.

![Overview](docs/images/overview.png)

- **Overview:** plain-language summary, key numbers, and an attack timeline you can filter and replay
- **Attackers:** every flagged IP, with a panel explaining how dangerous it is
- **Detection rules, Rules vs ML, Pipeline, Experiments:** the methods and results behind the project

<details>
<summary>More screenshots</summary>

![Attacker detail](docs/images/attacker_detail.png)
![Detection rules](docs/images/detection.png)
![Rules vs ML](docs/images/ml.png)
![Pipeline](docs/images/pipeline.png)
![Experiments](docs/images/experiments.png)

</details>

## Results

- Combining Rules A, B and C reached **F1 0.965** (precision 0.977, recall 0.953). Rule A alone caught 66.5% of attacks and none of the slow or distributed ones.
- Hydra and Nmap attacks from the Kali lab were flagged by the rules.
- No single port-scan threshold separates a real scanner from busy benign hosts, which is where ML helps.
- Streaming raised its first alert in **5.4 s**, against **71.2 s** for the full batch pipeline.
- On 2.83M rows, more workers were **slower** (9.6 s, 11.8 s, 16.1 s for 1, 2 and 3 workers).

<details>
<summary>Full results tables</summary>

**Brute force, synthetic data (A + B + C)**

| TP | FP | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|
| 860 | 20 | 42 | 0.977 | 0.953 | 0.965 |

**Port scan window size (synthetic data)**

| Window | Precision | Recall | Attackers found |
|---|---|---|---|
| 1 min, slide 10 s | 1.000 | 0.897 | 5 of 7 |
| 5 min, slide 30 s | 1.000 | 1.000 | 7 of 7 |

**Port-scan threshold sweep (CICIDS2017, 1 scanner vs 17,004 benign IPs)**

| Threshold | Scanner caught | Benign IPs flagged |
|---|---|---|
| 15 | 1 of 1 | 447 |
| 50 | 1 of 1 | 55 |
| 100 | 1 of 1 | 17 |
| 200 | 1 of 1 | 7 |
| 500 | 1 of 1 | 4 |
| 1000 | 0 of 1 | 2 |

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

**Scalability (2.83M rows)**

| Workers | Cores | Time |
|---|---|---|
| 1 | 2 | 9.55 s |
| 2 | 4 | 11.79 s |
| 3 | 6 | 16.12 s |

</details>

**Limitations**

- Scalability was tested at one data size on one laptop, so all workers share the same hardware. Larger data or separate machines are needed to show a speed-up.
- The batch and streaming timings cover different spans (whole pipeline versus Kafka to MongoDB), so the gap is indicative, not like-for-like.
- Each CICIDS2017 attack type has a single real attacker IP, so recall is always 1.0 and precision rests on very few IPs.

## Tech Stack

- **Ingestion:** Apache Kafka
- **Storage:** Hadoop HDFS
- **Processing:** Apache Spark, PySpark, Structured Streaming, MLlib
- **Results store:** MongoDB
- **Dashboard:** HTML, CSS, JavaScript, served by Python
- **Attack simulation:** Kali Linux (Nmap, Hydra)
- **Infrastructure:** Docker Compose
- **Language:** Python

## Repository Structure

```
docker/        Docker Compose files and service configuration
ingestion/     Log generator and Kafka producers
spark_jobs/    Batch, streaming, ML and evaluation jobs
dashboard/     Web dashboard and serve.py
lab/           Kali and SSH target lab setup
docs/          Screenshots and demo GIF
```

## Run the demo

```bash
cd docker && docker compose up -d && cd ..
python ingestion/kafka_producer.py
```

Spark jobs run inside the Spark container, because the HDFS host `namenode` only exists inside Docker's network:

```bash
docker exec -it spark-master /opt/spark/bin/spark-submit \
  --master spark://spark-master:7077 \
  --packages org.apache.spark:spark-sql-kafka-0-10_2.12:3.5.3 \
  --conf spark.jars.ivy=/tmp/.ivy --conf spark.hadoop.dfs.replication=2 \
  --py-files /opt/spark-jobs/parse_logs.py \
  /opt/spark-jobs/kafka_to_hdfs.py
```

Run the other jobs the same way: `detect_brute_force.py`, `evaluate_rules_v2.py`, `stream_brute_force_mongo.py`, `train_rf.py`, `compare_rules_vs_ml.py`, `benchmark_scalability.py`, `measure_streaming_latency.py`.

Then start the dashboard and open <http://localhost:8000>:

```bash
python dashboard/serve.py
```

## Roadmap

- [x] Infrastructure: Kafka, HDFS, Spark, MongoDB
- [x] Data: generator, Kali attacks, CICIDS2017, Kafka and HDFS ingestion
- [x] Detection: rules (batch and streaming), ML, alert storage
- [x] Evaluation: scalability, batch vs streaming, rules vs ML
- [x] Dashboard: live alerts, threat overview, trends, top sources
- [ ] Research: literature review, gap and objectives, paper draft
