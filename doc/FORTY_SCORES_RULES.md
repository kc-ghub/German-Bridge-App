# 四十分 (40 Scores) — Official Game Rules & Reference

## 1. Overview & Setup
* **Players:** 4 players in fixed 2v2 partnerships across the table:
  * **Team A:** Seat 1 & Seat 3
  * **Team B:** Seat 2 & Seat 4
* **Turn & Dealing Order:** Anti-clockwise (`Seat 1 → Seat 4 → Seat 3 → Seat 2 → Seat 1`).
* **Deck (54 Cards):** Standard 52 cards (`♠`, `♥`, `♦`, `♣` × `2` through `A`) + **Color Joker (大王)** + **Grey Joker (小王)**.
* **Point Cards (100 Points Total):**
  * `5` = **5 points**
  * `10` = **10 points**
  * `K` = **10 points**
  * All other cards (including Jokers and `A`) = **0 points**

---

## 2. Level Progression & Must-Play Levels
* **Level Track:** `2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → J → Q → K → A`
* **Starting State:** Both teams start at **Level `2`**.
* **Must-Play Level `2`:**
  * A team **must win a round as Banker while on Level `2`** before it can advance past `2`.
  * If Attackers take Banker while on Level `2`, they become Banker at **Level `2` (`+0` levels)** regardless of how many points they scored (`40–100`). Banker may switch back and forth at Level `2` until one team successfully defends as Banker at `2`.
* **Must-Play Level `A` & Match Victory:**
  * Multi-level jumps cannot skip past `A` (e.g., jumping `+3` from `K` lands on `A`).
  * **Attackers (`閒家`) can NEVER win the match:** If Attackers are at Level `A` (or reach `A`) and win the round (`>= 40` pts, or win the last trick to take Hostship), their level caps at `A` and they only capture **Hostship (`莊家`)**—the match continues.
  * **Only the Defending Host (`莊家`) can win the match:** A team wins the overall match **if and only if** they **started the round already at Level `A`** as the Defending Host and **successfully defend** Hostship (`< 40` pts to Attackers and without losing Hostship).
  * If a Defending Host starts a round below `A` (e.g., `J`, `Q`, or `K`) and advances to `A` during that round, their level caps at `A` and they must defend a subsequent round starting as Host on Level `A` to win.
* **Floor Clamp:** Level drops can never go below **`2`**.

---

## 3. Dealing, Calling Trump & Banker Assignment

### 3.1 Dealing
* **12 cards** are dealt to each player in anti-clockwise rotation ($12 \times 4 = 48$ cards), leaving **6 cards** face-down in the center **Kitty (底牌)**.

### 3.2 Calling Trump (亮主) — First Flip is Final
* **Case A — Open Banker (Round 1 or immediately after a Zero-Point Revolution):**
  * All 4 players may flip a Level Card matching **their own team's current level**.
  * The **first player to flip** becomes the **Banker**, sets that card's suit as the **Trump Suit**, and sets the round's active level (`handLevel`) to their team's level. The flipped card stays in their hand (revealed).
  * **No-Flip Kitty Fallback:** If nobody flips during dealing, the **Dealer becomes Banker** (`handLevel = dealerTeam.level`). The 6 kitty cards are revealed in order until a card matching `handLevel` appears (setting its suit as Trump); if none match, the **highest-rank non-Joker card's suit** in the kitty sets Trump (ties broken by first in kitty order).
* **Case B — Established Banker (All normal subsequent rounds):**
  * The Banker and `handLevel` (`bankerTeam.level`) are already fixed from the previous hand's result.
  * **All 4 players** may flip a card matching `handLevel` to set the **Trump Suit** (first flip is final; Banker does not change).
  * **No-Flip Kitty Fallback:** Reveal kitty cards in order searching for `handLevel`; if none match, use the highest non-Joker card's suit.

---

## 4. Card Power Hierarchy

### 4.1 Standard Hierarchy (Whenever a Hand Flip Occurs, or in Case B)
*(Note: Off-suit Level Cards belong strictly to the **Trump Suit**, not their printed suit.)*
1. **Color Joker (大王)**
2. **Grey Joker (小王)**
3. **Trump-Suit Level Card** (e.g., `7♠` when `♠` is Trump and `handLevel = 7`)
4. **Off-Suit Level Cards** (`7♥`, `7♦`, `7♣` — equal rank; ties broken by earliest play order in the trick)
5. **Remaining Trump Suit:** `A > K > Q > J > 10 > 9 > 8 > 7 > 6 > 5 > 4 > 3 > 2` (skipping `handLevel`)
6. **Led Side Suit:** `A > K > Q > J > 10 > 9 > 8 > 7 > 6 > 5 > 4 > 3 > 2` (skipping `handLevel`)
7. **Other Side Suits:** `0` (cannot win)

### 4.2 Open-Banker Kitty Fallback Hierarchy (Inverted Banker Level)
When an **Open Banker** round resolves Trump via the **6-card Kitty** (nobody flipped in hand):
* **Attackers' Level Card (`attackerTeam.level`)** sits at the **top of Trump** (immediately below Grey Joker, above Trump `A`).
* **Banker's Level Card (`bankerTeam.level`)** sits at the **bottom of Trump** (even below `2` of Trump; Trump-suit variant beats off-suit variants).
* If both teams share the same level (e.g., Round 1 at `2`), **card ownership determines rank**: played by an Attacker = top trump; played by the Banker's team = bottom trump.

---

## 5. Zero-Point Revolution (革命)
* After Banker and Trump are resolved—and **before** the Banker picks up the 6-card kitty—any **Attacker** (`Seat % 2 !== BankerSeat % 2`) holding **zero point cards** (no `5`, `10`, or `K`) may call **Revolution** (once per attacker per hand).
* If their **partner agrees**, the round immediately forfeits with no score change and redeals starting from the caller as an **Open Banker** round.

---

## 6. Burying the Kitty (埋底)
* The Banker picks up the **6 kitty cards** (18 cards total in hand) and selects **any 6 cards** (point cards, Jokers, and Trumps are all permitted) to bury face-down. These 6 cards remain hidden until the end of the hand.

---

## 7. Trick-Taking Rules
The Banker leads Trick 1. The winner of each trick leads the next until all hands are empty.

### 7.1 Single Card Lead
* Followers must play the **led effective suit** (`TRUMP` or `♠`/`♥`/`♦`/`♣`) if they hold any. If void, they may play Trump to ruff or discard any card.

### 7.2 Multi-Card Throw (甩牌 — Leader Only, Non-Trump Suit Only)
* The trick leader may play **2 or more cards** of the **same non-trump effective suit** (no consecutive requirement).
* **Validation & Throw Fault:**
  * The throw is valid only if **no other player** holds a card in that suit higher than the **lowest card** in the throw (`maxOpponentCard <= minThrownCard`).
  * **If Faulted:** The leader is forced to play only the **lowest card** from the attempted throw (taking the remaining cards back into hand), and the leader's team immediately **drops 1 level** (clamped at `2`; `handLevel` stays frozen for the current hand).
* **Following a Valid Throw ($N$ Cards):**
  * Followers must play $N$ cards of the led suit if they hold $\ge N$; otherwise they play all cards of that suit and fill the remaining slots with any cards.
  * A valid throw is beaten **only** if a follower is completely void in the led suit and plays **$N$ Trump cards** (highest single trump wins; ties broken by earliest play order).

### 7.3 4-of-a-Kind Bomb (炸彈 — Leader Only)
* **4 cards of identical rank** (e.g., four `7`s or four `J`s). **Active Level Cards cannot form a Bomb.**
* **Following a Bomb:** Every follower must play **1 card from each of the 3 non-trump suits + 1 Trump card** (if void in any required suit, substitute any card).
* **Winning a Bomb:** A Bomb is beaten **only** by a **higher-rank 4-of-a-kind Bomb** (e.g., `4-J` beats `4-7`). Non-bomb plays—even with Jokers—cannot beat a Bomb.

---

## 8. Final Trick (摳底) & Scoring Matrix
* Only point cards (`5`, `10`, `K`) captured by the **Attacking Team** are counted.
* **Final Trick Bonus (摳底):** If the **Attacking Team wins the final trick**, the points inside the Banker's **6 buried cards** are added at **1× face value** to the Attackers' captured points **before** determining the score band.
* **Banker Rotation:**
  * **Banker Stays:** The exact same player remains Banker next hand.
  * **Attackers Take Banker:** Banker passes **anti-clockwise** to the next player after the previous Banker.

| Attackers' Total Points | Attackers Won Last Trick (摳底成功) | Attackers Lost Last Trick (摳底失敗) |
| :--- | :--- | :--- |
| **0 pts** | Take Banker (`+0` levels) | **Banker stays (`+5` levels)** |
| **5 – 35 pts** | Take Banker (`+0` levels) | **Banker stays (`+1` level)** |
| **40 – 55 pts** | Take Banker (`+1` level) | Take Banker (`+0` levels) |
| **60 – 75 pts** | Take Banker (`+2` levels) | Take Banker (`+1` level) |
| **80 – 85 pts** | Take Banker (`+3` levels) | Take Banker (`+2` levels) |
| **90 – 95 pts** | Take Banker (`+4` levels) | Take Banker (`+3` levels) |
| **100 pts** | Take Banker (`+5` levels) | Take Banker (`+4` levels) |

---

## 9. End-of-Round Flow & Ready Gate
* **Automatic Calculation:** As soon as the final card of the final trick is played and resolved, the engine automatically computes captured points, the buried Kitty bonus (`摳底`), level updates, and Host rotation into the **Round Summary** screen (`HAND_COMPLETE`, or `MATCH_OVER` if won).
* **Next-Round Gate (`config.requireAllReady`, default `true`):**
  * **When `requireAllReady === true`:** All 4 players see a live readiness list (`✅` / `⏳`) and a **"Ready for Next Round"** button. Once all players click Ready, the next round deals automatically.
  * **When `requireAllReady === false`:** Only the Host sees the **"Start Next Round"** button while other players wait for the Host.