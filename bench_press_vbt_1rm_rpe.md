# ベンチプレスの挙上速度を用いた1RM・RPE推定式

## 1. 推定モデルの前提条件

VBT（Velocity Based Training：挙上速度に基づくトレーニング）の理論を用いて、使用重量とバーの挙上速度から推定1RM（e1RM）および推定RPE（eRPE）を算出する。

### 適用条件

- フラット・バーベルベンチプレス
- 1セットあたり1〜4レップ
- 胸でバーベルをバウンドさせない
- 胸から肘の伸展完了まで、十分な可動域を確保する
- コンセントリック局面では常に最大速度で挙上する意識を持つ
- グリップ幅、ブリッジ、胸上での静止時間を統一する
- 意図的なスロートレーニングは対象外とする

### 基本原理

1RMの推定にはセット内の最速レップの挙上速度を、RPEの推定にはセット終了時の挙上速度を使用する。

同じ重量でもセット内で疲労が蓄積すると挙上速度は低下するため、両者を区別する必要がある。

## 2. 変数の定義

| 変数 | 定義 | 単位 |
|---|---|---|
| $W$ | 使用重量（バーを含む） | kg |
| $n$ | 実施レップ数（1〜4） | 回 |
| $v_i$ | 第iレップの平均挙上速度 | m/s |
| $v_{\max}$ | セット内の最速レップの平均挙上速度 | m/s |
| $v_{\mathrm{last}}$ | 最終レップの平均挙上速度 | m/s |
| $v_{\mathrm{1RM}}$ | 1RM挙上時の平均挙上速度 | m/s |
| $I$ | 相対負荷強度 | % |
| $RIR$ | 残り挙上可能回数 | 回 |
| $e1RM$ | 推定1RM | kg |
| $eRPE$ | 推定RPE | 0〜10 |

ここでの平均挙上速度（MV）は、挙上局面全体の平均速度を指し、瞬間的な最高速度や平均推進速度（MPV）とは区別する。

$$
v_{\max}=\max(v_1,v_2,\ldots,v_n)
$$

$$
v_{\mathrm{last}}=v_n
$$

## 3. 推定1RM（e1RM）の算出

### 3.1 相対負荷強度の推定

González-Badillo & Sánchez-Medina（2010）の負荷・速度関係に基づき、平均挙上速度（MV）を用いた以下の二次回帰式を採用する。

$$
\boxed{I=113.02-75.865v_{\max}+7.5786v_{\max}^{2}}
$$

前回答で示した回帰モデルの指標：

| 指標 | 数値 |
|---|---:|
| 決定係数（$R^2$） | 0.979 |
| 推定標準誤差（SEE） | 3.77%1RM |

### 3.2 推定1RMの計算式

相対負荷強度の定義より、

$$
I=\frac{W}{e1RM}\times100
$$

これを変形すると、

$$
e1RM=\frac{100W}{I}
$$

したがって、

$$
\boxed{e1RM=\frac{100W}{113.02-75.865v_{\max}+7.5786v_{\max}^{2}}}
$$

### 3.3 挙上速度と相対負荷強度の対応表

| 平均挙上速度 | 推定%1RM | 使用重量100kgの場合のe1RM |
|---:|---:|---:|
| 0.20 m/s | 98.2% | 101.9 kg |
| 0.25 m/s | 94.5% | 105.8 kg |
| 0.30 m/s | 90.9% | 110.0 kg |
| 0.35 m/s | 87.4% | 114.4 kg |
| 0.40 m/s | 83.9% | 119.2 kg |
| 0.45 m/s | 80.4% | 124.4 kg |
| 0.50 m/s | 77.0% | 129.9 kg |
| 0.60 m/s | 70.2% | 142.4 kg |
| 0.70 m/s | 63.6% | 157.2 kg |
| 0.80 m/s | 57.2% | 174.9 kg |
| 0.90 m/s | 50.9% | 196.5 kg |
| 1.00 m/s | 44.7% | 223.5 kg |

---

## 4. 推定RPE（eRPE）の算出

### 4.1 RIRとRPEの関係

パワーリフティングで一般的に使用されるRIRベースのRPEを採用する。

$$
RPE\approx10-RIR
$$

| RPE | RIR | 状態 |
|---:|---:|---|
| 10 | 0 | 追加挙上不可能 |
| 9.5 | 0.5 | 追加1レップは困難だが重量に若干の余裕あり |
| 9 | 1 | 残り1レップ |
| 8.5 | 1.5 | 残り1〜2レップ |
| 8 | 2 | 残り2レップ |
| 7.5 | 2.5 | 残り2〜3レップ |
| 7 | 3 | 残り3レップ |
| 6 | 4 | 残り4レップ |

※小数のRIRは連続的な推定値として扱う。

### 4.2 挙上速度からRIRを推定する

Morán-Navarro et al.（2019）の研究に基づく速度基準として、前回答では以下の値を採用した。この速度基準はQin et al.（2025）の研究でも検討されている。

- RIR 2：0.27 m/s
- RIR 4：0.36 m/s

この2点から線形近似式を導出する。

1RIRあたりの速度差は、

$$
k=\frac{0.36-0.27}{4-2}=0.045
$$

RIR 0に相当する速度を外挿すると、

$$
v_{\mathrm{RIR0}}=0.27-2\times0.045=0.18
$$

したがって、推定RIRは、

$$
\boxed{eRIR=\max\left(0,\frac{v_{\mathrm{last}}-0.18}{0.045}\right)}
$$

### 4.3 推定RPEの計算式

$$
eRPE=10-eRIR
$$

RPEを0〜10の範囲に制限すると、

$$
\boxed{eRPE=\operatorname{clamp}\left(10-\frac{v_{\mathrm{last}}-0.18}{0.045},0,10\right)}
$$

簡略化した場合、

$$
\boxed{eRPE\approx\operatorname{clamp}(14-22.2222v_{\mathrm{last}},0,10)}
$$

ここで、`clamp(x, a, b) = max(a, min(b, x))` と定義する。

**このRPE推定式は研究で示された2点をもとに独自に線形近似したものであり、論文に掲載された回帰式そのものではない。** 特にRPE6未満およびRPE8超は外挿となる。低RPE域の数値は便宜的な指標であり、標準的なRIRベースのRPE尺度との厳密な一致を意味しない。

### 4.4 最終レップ速度と推定RPEの対応表

| 最終レップの平均挙上速度 | 推定RIR | 推定RPE |
|---:|---:|---:|
| 0.1800 m/s | 0 | 10 |
| 0.2025 m/s | 0.5 | 9.5 |
| 0.2250 m/s | 1 | 9 |
| 0.2475 m/s | 1.5 | 8.5 |
| 0.2700 m/s | 2 | 8 |
| 0.2925 m/s | 2.5 | 7.5 |
| 0.3150 m/s | 3 | 7 |
| 0.3375 m/s | 3.5 | 6.5 |
| 0.3600 m/s | 4 | 6 |

---

## 5. 速度低下率（Velocity Loss）

補助的な疲労指標として、セット内の速度低下率を算出する。

$$
\boxed{VL=\left(1-\frac{v_{\mathrm{last}}}{v_{\max}}\right)\times100}
$$

速度低下率はセット内の疲労を評価する指標として利用できる。ただし、1レップの場合は常に0%となるため、速度低下率だけからRPEを推定することはできない。

---

## 6. 計算例

100kg × 3レップを実施した場合を想定する。

| レップ | 平均挙上速度 |
|---|---:|
| 1 | 0.35 m/s |
| 2 | 0.30 m/s |
| 3 | 0.27 m/s |

### 推定1RM

$$
e1RM=\frac{100\times100}{113.02-75.865\times0.35+7.5786\times0.35^2}
$$

$$
e1RM\approx114.4\ \mathrm{kg}
$$

### 推定RPE

$$
eRPE=10-\frac{0.27-0.18}{0.045}=8.0
$$

### 速度低下率

$$
VL=\left(1-\frac{0.27}{0.35}\right)\times100
$$

$$
VL\approx22.9\%
$$

### 推定結果

| 指標 | 推定値 |
|---|---:|
| 推定1RM | 114.4 kg |
| 推定RPE | 8.0 |
| 相対負荷強度 | 87.4% |
| 推定RIR | 2.0回 |
| 速度低下率 | 22.9% |

---

## 7. 推定シミュレーター

Markdown単体では対話型入力フォームを実行できないため、外部環境で実行可能なPythonコードで代替する。`weight` と `velocities` を変更することで計算できる。

```python
import math


def estimate_bench_press(weight, velocities):
    if not math.isfinite(weight) or weight <= 0:
        raise ValueError("重量は正の有限値である必要があります")
    if not 1 <= len(velocities) <= 4:
        raise ValueError("レップ数は1〜4回です")
    if not all(math.isfinite(v) and v > 0 for v in velocities):
        raise ValueError("速度は正の有限値（m/s）である必要があります")

    vmax = max(velocities)
    vlast = velocities[-1]
    intensity = 113.02 - 75.865 * vmax + 7.5786 * vmax**2
    # 範囲外の相対負荷強度および過大な速度の外挿を拒否する。
    # 1.0 m/sは本実装の暫定的な上限であり、検証済みの境界ではない。
    valid = 0 < intensity <= 100 and vmax <= 1.0
    e1rm = 100 * weight / intensity if valid else None
    erir = max(0, (vlast - 0.18) / 0.045)
    erpe = max(0, min(10, 10 - erir))
    velocity_loss = 100 * (1 - vlast / vmax)
    rounded_rpe = math.floor(erpe * 2 + 0.5) / 2

    return {
        "e1RM_kg": round(e1rm, 1) if e1rm is not None else None,
        "eRPE": round(erpe, 2),
        "rounded_RPE": rounded_rpe,
        "eRIR": round(erir, 2),
        "intensity_percent": round(intensity, 2),
        "velocity_loss_percent": round(velocity_loss, 2),
        "RPE_extrapolated": not (0.27 <= vlast <= 0.36),
    }


weight = 100
velocities = [0.35, 0.30, 0.27]
print(estimate_bench_press(weight, velocities))
```

- 胸でのバウンドなし、最大速度での挙上などの条件は測定者が確認する。
- `RPE_extrapolated` が `True` の場合、RPEは外挿領域の参考値として扱う。
- `e1RM_kg` が `None` の場合、1RM推定式の適用範囲や個人補正を確認する。

---

## 8. 個人差を考慮した高精度モデル

汎用的な係数を使用するよりも、個人ごとの負荷・速度プロファイルを作成することで推定精度の改善が期待できる。

### 8.1 個人補正1RM推定式

複数の重量と平均挙上速度から、以下の線形回帰モデルを作成する。

$$
W=a+bv
$$

ここで、$b<0$ とする。

異なる2重量を使用した場合の係数は、

$$
b=\frac{W_2-W_1}{v_2-v_1}
$$

$$
a=W_1-bv_1
$$

個人の1RM挙上速度を代入することで、

$$
\boxed{e1RM=a+bv_{\mathrm{1RM}}}
$$

を得る。

実用上は2点だけではなく、複数の異なる重量で回帰分析することが望ましい。

### 8.2 個人補正RPE推定式

$$
\boxed{eRPE=\operatorname{clamp}\left(10-\frac{v_{\mathrm{last}}-v_{\mathrm{RIR0}}}{k},0,10\right)}
$$

| パラメータ | 意味 | 汎用初期値 |
|---|---|---:|
| $v_{\mathrm{RIR0}}$ | 限界セットの最終成功レップ速度 | 0.18 m/s |
| $k$ | RIRが1増加するごとの速度差 | 0.045 m/s |

個人のトレーニング記録からこれらのパラメータを補正する。

なお、1RM挙上時の速度と複数レップで限界に達した際の最終挙上速度は、必ずしも一致しないため、別々に管理する。

---

## 9. 実装用の最終ロジック

```text
INPUT:
    W       = 使用重量 (kg)
    n       = レップ数 (1〜4)
    V[]     = 各レップの平均挙上速度 (m/s)

VALIDATION:
    W > 0
    1 <= n <= 4
    length(V) == n
    all(V > 0)
    重量と速度が有限値
    胸でのバウンドなし
    最大速度での挙上

CALCULATION:
    Vmax  = MAX(V)
    Vlast = V[n - 1]

    Intensity =
        113.02
        - 75.865 * Vmax
        + 7.5786 * Vmax^2

    IF Intensity <= 0 OR Intensity > 100 OR Vmax > 1.0:
        e1RM = INVALID
    ELSE:
        e1RM = 100 * W / Intensity

    eRIR = MAX(0, (Vlast - 0.18) / 0.045)

    eRPE = MAX(0, MIN(10, 10 - eRIR))

    VelocityLoss =
        100 * (1 - Vlast / Vmax)

    RoundedRPE =
        FLOOR(eRPE * 2 + 0.5) / 2

    RPE_extrapolated = Vlast < 0.27 OR Vlast > 0.36

OUTPUT:
    e1RM
    eRPE
    RoundedRPE
    eRIR
    Intensity
    VelocityLoss
    RPE_extrapolated
```

---

## 10. モデルの限界と注意事項

今回採用した汎用係数は主にスミスマシンを用いた研究に由来する。フリーウェイト、胸でのバウンドなし、1〜4レップという条件に完全に特化して検証された統合モデルではない。

また、速度からRIRを推定する際には性別や個人差、使用重量などの影響がある。速度のみから正確なRIRを推定できるとは限らない。

したがって、1RMとRPEは確定値ではなく推定値として使用し、個人データの蓄積に伴って係数を補正することを推奨する。第7・9節の速度上限1.0 m/sは過大な外挿を避けるための暫定的な実装上の制限であり、研究により確立された適用境界ではない。

---

## 11. 参考文献

以下は前回答で提示した参考文献リンクであり、本Markdown化にあたり新たな文献検証は行っていない。

| 著者・発表年 | 研究内容・リンク |
|---|---|
| González-Badillo & Sánchez-Medina（2010） | [負荷と挙上速度の関係](https://pubmed.ncbi.nlm.nih.gov/20180176/) |
| Helms et al.（2017） | [パワーリフティングにおけるRPEと挙上速度の関係](https://pubmed.ncbi.nlm.nih.gov/27243918/) |
| Morán-Navarro et al.（2019） | [挙上速度とRIRの関係](https://pubmed.ncbi.nlm.nih.gov/29944141/) |
| Rodríguez-Rosell et al.（2020） | [速度低下率とRIRの関係](https://pubmed.ncbi.nlm.nih.gov/31045753/) |
| García-Ramos et al.（2021） | [個人別の負荷・速度関係による1RM推定](https://pubmed.ncbi.nlm.nih.gov/33771947/) |
| Qin et al.（2025） | [ベンチプレスにおけるRIR推定手法の比較](https://pmc.ncbi.nlm.nih.gov/articles/PMC11934800/) |

## 12. 最終採用式

個人補正データが存在しない段階では、以下の2式を暫定的な初期モデルとして採用する。

### 推定1RM

$$
\boxed{e1RM=\frac{100W}{113.02-75.865v_{\max}+7.5786v_{\max}^{2}}}
$$

```text
e1RM = 100 * W / (113.02 - 75.865 * Vmax + 7.5786 * Vmax^2)
```

### 推定RPE

$$
\boxed{eRPE=\operatorname{clamp}\left(10-\frac{v_{\mathrm{last}}-0.18}{0.045},0,10\right)}
$$

```text
eRPE = MAX(0, MIN(10, 10 - (Vlast - 0.18) / 0.045))
```

1〜4レップという条件であれば、最速レップから最大筋力を推定し、最終レップから限界への近接度を推定する、この2系統のモデルが実装しやすい。ただし、個人差や負荷条件を考慮した検証・補正が必要である。
