function lab(id) {
  let graphs = {},
    translations = {},
    timer,
    version = 0;
  const fold = (v) => v.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const matches = (k, q) =>
    q.startsWith('"') && q.endsWith('"') && q.length > 1
      ? k.term.toLowerCase() === q.slice(1, -1).toLowerCase()
      : fold(k.term + " " + k.note).includes(fold(q));
  const qs = (values) => new URLSearchParams(values).toString();
  const url = new URLSearchParams(location.search);
  const api = async (path, body, method) => {
    const r = await fetch("/api/" + path, {
      method: method || (body === undefined ? "GET" : "POST"),
      headers: {
        "Content-Type":
          typeof body === "string" ? "text/plain" : "application/json",
        "X-TideSonar": "local",
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    const result = await r.json().catch(() => null);
    if (!r.ok)
      throw Error(
        typeof result?.detail === "string"
          ? result.detail
          : result?.detail?.[0]?.msg || "请求失败 " + r.status,
      );
    return result;
  };
  const plot = (name, labels, data, label, rank = false) => {
    graphs[name]?.destroy();
    graphs[name] = new Chart(document.getElementById(name), {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            data,
            label,
            borderColor: "#6854dd",
            pointRadius: (c) => (c.raw === 201 ? 6 : 3),
            pointStyle: (c) => (c.raw === 201 ? "crossRot" : "circle"),
            pointBorderColor: (c) => (c.raw === 201 ? "#e04141" : "#6854dd"),
            spanGaps: true,
            segment: {
              borderDash: (c) =>
                c.p1DataIndex - c.p0DataIndex > 1 ? [4, 5] : undefined,
              borderColor: (c) =>
                c.p1DataIndex - c.p0DataIndex > 1 ? "#aaa" : "#6854dd",
            },
          },
        ],
      },
      options: {
        animation: false,
        maintainAspectRatio: false,
        scales: {
          y: {
            reverse: rank,
            ticks: { callback: (v) => (rank && v === 201 ? "未上榜" : v) },
          },
        },
        plugins: {
          tooltip: {
            callbacks: {
              label: (c) =>
                rank && c.raw === 201 ? "未上榜" : label + " " + c.raw,
            },
          },
        },
      },
    });
  };
  return {
    id,
    app: {},
    apps: [],
    base: "apps/" + id,
    stores: [],
    country: url.get("country") || "us",
    tab: id ? "keys" : "discover",
    keys: [],
    settings: {},
    byCount: false,
    shownKeys: 100,
    shownIdeas: 100,
    shareDark: false,
    tags: [],
    newTag: "",
    color: "#7558e8",
    selectedTags: [],
    editTags: [],
    note: "",
    batchTag: "",
    modal: "",
    current: {},
    message: "",
    busy: "",
    error: "",
    cancel: false,
    terms: "",
    storeQuery: "",
    markets: [],
    destination: id,
    migrate: false,
    override: false,
    preview: null,
    q: "",
    allStores: false,
    period: "0",
    state: "",
    min: {},
    max: {},
    dense: localStorage.dense === "true",
    advanced: false,
    order: "",
    asc: true,
    selected: [],
    dragCol: "",
    shown: [],
    widths: {},
    defaults: [],
    get activeColumns() {
      return this.columns.filter(([k]) => this.shown.includes(k));
    },
    cellStyle(k) {
      if (!this.widths[k]) return {};
      const w = Math.min(600, Math.max(65, Number(this.widths[k]))) + "px";
      return {
        width: w,
        minWidth: w,
        maxWidth: w,
        overflow: "hidden",
        textOverflow: "ellipsis",
      };
    },
    moveCol(k) {
      let i = this.columns.findIndex((v) => v[0] === this.dragCol),
        j = this.columns.findIndex((v) => v[0] === k);
      if (i < 0) return;
      const list = this.columns.slice();
      list.splice(j, 0, ...list.splice(i, 1));
      this.columns = list;
      this.saveColumns();
    },
    saveColumns() {
      localStorage.sonarCols = JSON.stringify({
        order: this.columns.map((c) => c[0]),
        shown: this.shown,
        widths: this.widths,
      });
    },
    resetColumns() {
      this.columns = this.defaults.slice();
      this.shown = this.columns.map((c) => c[0]);
      this.widths = {};
      this.saveColumns();
    },
    columns: [
      ["term", "关键词"],
      ["country", "商店"],
      ["current_rank", "排名"],
      ["change", "趋势"],
      ["popularity", "热度"],
      ["difficulty", "估算难度"],
      ["total", "榜单"],
      ["note", "备注"],
      ["updated", "最近更新"],
    ],
    metrics: [
      ["current_rank", "排名"],
      ["change", "变化"],
      ["popularity", "热度"],
      ["difficulty", "难度"],
      ["total", "榜单数量"],
    ],
    chartPeriod: localStorage.chartPeriod || "30",
    stats: "",
    ranked: [],
    rankInfo: "",
    rankLang: "",
    ai: false,
    mode: "reverse",
    target: url.get("app") || "",
    seed: "",
    category: "",
    ideas: [],
    picked: [],
    ideaQuery: "",
    minPop: "",
    maxDiff: "",
    ideaOrder: "",
    hideTracked: false,
    localeQuery: "",
    byLanguage: false,
    phrase: "",
    language: "EN",
    translated: "",
    autoTranslate: false,
    job: {},
    history: [],
    days: [],
    ratingRows: [],
    summary: [],
    daily: false,
    start: "",
    end: "",
    ratingStore: "",
    metric: "count",
    get tabs() {
      return [
        ...(id ? [["keys", "关键词"]] : []),
        ["discover", "推荐与反查"],
        ...(this.app.app_id > 0 ? [["ratings", "评分趋势"]] : []),
        ["local", "商店与翻译"],
        ["data", "数据与设置"],
      ];
    },
    get modalTitle() {
      return {
        add: "批量添加关键词",
        copy: "复制关键词",
        edit: this.current.term,
        tags: "管理全局标签",
        csv: "导入与导出",
        ranking: "搜索榜单 · " + this.current.term,
        trend: "排名历史 · " + this.current.term,
      }[this.modal];
    },
    get storeList() {
      const n = {};
      for (const k of this.keys) n[k.country] = (n[k.country] || 0) + 1;
      return this.stores
        .map((s) => ({ ...s, n: n[s.code] || 0 }))
        .sort(
          (a, b) =>
            (this.byCount ? b.n - a.n : 0) ||
            a.name.localeCompare(b.name, "zh"),
        );
    },
    store(code) {
      return this.stores.find((s) => s.code === code);
    },
    storeLabel(s) {
      return s
        ? s.code.toUpperCase() + " · " + s.name + (s.n ? " (" + s.n + ")" : "")
        : "";
    },
    get languages() {
      let s = this.store(this.country);
      return s
        ? "主语言 " +
            s.primary +
            "　附加语言 " +
            (s.secondary.join("、") || "无")
        : "";
    },
    get matching() {
      return this.stores.filter((s) =>
        this.storeLabel(s)
          .toLowerCase()
          .includes(this.storeQuery.toLowerCase()),
      );
    },
    get locales() {
      return this.stores.filter((s) =>
        [s.code, s.name, s.primary, ...s.secondary]
          .join(" ")
          .toLowerCase()
          .includes(this.localeQuery.toLowerCase()),
      );
    },
    get counts() {
      let m = {};
      for (const s of this.locales)
        for (const [i, l] of [s.primary, ...s.secondary].entries()) {
          m[l] ??= [l, 0, 0];
          m[l][i ? 2 : 1]++;
        }
      return Object.values(m).sort((a, b) => b[1] + b[2] - a[1] - a[2]);
    },
    time(v) {
      return v
        ? new Date(v + "Z").toLocaleString("zh-CN", { hour12: false })
        : "—";
    },
    signed(v) {
      return v == null ? "—" : (v > 0 ? "+" : "") + Number(v.toFixed(2));
    },
    delta(k) {
      return {
        lost: "#" + k.last_rank + " → 出榜",
        out: "未上榜",
        new: "新上榜",
        ranked: this.signed(k.change),
        unknown: "—",
      }[k.trend];
    },
    tone(k) {
      return k.trend === "lost" || k.change < 0
        ? "bad"
        : k.trend === "new" || k.change > 0
          ? "up"
          : "";
    },
    spark(k) {
      const ranks = k.spark.filter((v) => v && v <= 200),
        lo = Math.min(...ranks),
        span = Math.max(1, Math.max(...ranks) - lo);
      return k.spark
        .map((v, i) => {
          const x = 2 + (86 * i) / Math.max(1, k.spark.length - 1);
          if (v == null) return "";
          const y = 2 + (16 * (v - lo)) / span;
          return (k.spark[i - 1] ? "L" : "M") + x + " " + y + "l.1 0";
        })
        .join(" ");
    },
    sortBy(k) {
      this.asc = this.order === k ? !this.asc : true;
      this.order = k;
    },
    get filtered() {
      const value = (k, a) =>
        a === "change"
          ? k.trend === "lost"
            ? -201
            : k.trend === "new"
              ? 201
              : k.change
          : k[a];
      let out = this.keys.filter(
        (k) =>
          (this.allStores || k.country === this.country) &&
          matches(k, this.q) &&
          this.selectedTags.every((t) => k.tags.some((a) => a.id == t)) &&
          (!this.state ||
            (this.state === "active"
              ? k.is_active
              : this.state === "paused"
                ? !k.is_active
                : k.trend === this.state)) &&
          this.metrics.every(
            ([a]) =>
              ((!this.min[a] && this.min[a] !== 0) ||
                (value(k, a) != null && value(k, a) >= Number(this.min[a]))) &&
              ((!this.max[a] && this.max[a] !== 0) ||
                (value(k, a) != null && value(k, a) <= Number(this.max[a]))),
          ),
      );
      if (this.order)
        out.sort((a, b) => {
          let x = value(a, this.order),
            y = value(b, this.order);
          return x == null || y == null
            ? (x == null) - (y == null)
            : (this.asc ? 1 : -1) *
                (typeof x === "string" ? x.localeCompare(y) : x - y);
        });
      return out;
    },
    get checked() {
      const ids = new Set(this.selected);
      return this.filtered.filter((k) => ids.has(String(k.id)));
    },
    get visibleIdeas() {
      const tracked = new Set(
        this.keys
          .filter((k) => k.country === this.country)
          .map((k) => k.term.toLowerCase()),
      );
      let out = this.ideas.filter(
        (i) =>
          i.term.toLowerCase().includes(this.ideaQuery.toLowerCase()) &&
          (!this.hideTracked || !tracked.has(i.term.toLowerCase())) &&
          (this.minPop === "" ||
            (i.popularity != null && i.popularity >= +this.minPop)) &&
          (this.maxDiff === "" ||
            (i.difficulty != null && i.difficulty <= +this.maxDiff)),
      );
      const k = this.ideaOrder;
      if (k)
        out.sort((a, b) =>
          a[k] == null || b[k] == null
            ? (a[k] == null) - (b[k] == null)
            : (a[k] - b[k]) * (k === "popularity" ? -1 : 1),
        );
      return out;
    },
    get chosen() {
      const picked = new Set(this.picked);
      return this.visibleIdeas
        .filter((i) => picked.has(i.term))
        .map((i) => i.term);
    },
    async guard(fn) {
      this.error = "";
      this.message = "";
      try {
        return await fn();
      } catch (e) {
        this.error = this.message = e.message;
      }
    },
    async init() {
      this.defaults = this.columns.slice();
      const pref = JSON.parse(localStorage.sonarCols || "{}");
      if (pref.order)
        this.columns.sort(
          (a, b) => pref.order.indexOf(a[0]) - pref.order.indexOf(b[0]),
        );
      this.shown = pref.shown || this.columns.map((c) => c[0]);
      this.widths = pref.widths || {};
      await this.guard(async () => {
        [this.apps, this.stores, this.settings] = await Promise.all(
          ["apps", "storefronts", "settings"].map((p) => api(p)),
        );
        this.app = this.apps.find((a) => a.id === id) || {};
        if (id && !this.app.id) throw Error("找不到这个应用，请返回应用列表。");
        this.country =
          this.app.country || this.store(this.country)?.code || "us";
        if (this.app.app_id > 0) this.target = this.app.app_id;
        await this.loadKeys();
        if (!id && this.target) await this.discover();
      });
    },
    destroy() {
      clearTimeout(timer);
      Object.values(graphs).forEach((g) => g.destroy());
    },
    async loadKeys() {
      if (!id) return;
      await this.guard(async () => {
        [this.keys, this.tags] = await Promise.all([
          api(this.base + "/keywords?days=" + this.period),
          api("tags"),
        ]);
        this.selected = [];
        this.selectedTags = this.selectedTags.filter((v) =>
          this.tags.some((t) => t.id == v),
        );
      });
    },
    shortcut(e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === "k" && id) {
        e.preventDefault();
        this.openAdd();
      }
      if (e.key === "l") {
        e.preventDefault();
        this.$refs.store.focus();
      }
    },
    changeStore() {
      this.allStores = false;
      this.ideas = [];
      this.picked = [];
      this.selected = [];
      this.preview = null;
      version++;
    },
    switchTab(t) {
      this.tab = t;
      this.message = "";
      if (t === "ratings") this.readRatings();
      else clearTimeout(timer);
    },
    openAdd() {
      this.error = "";
      this.modal = "add";
      this.migrate = false;
      this.terms = "";
      this.markets = [this.country];
      this.storeQuery = "";
      this.$nextTick(() => this.$refs.terms.focus());
    },
    splitTerms() {
      return [
        ...new Set(
          this.terms
            .split(/[,，\n]+/)
            .map((t) => t.trim())
            .filter(Boolean),
        ),
      ];
    },
    async add(terms, countries) {
      await this.guard(async () => {
        if (!terms.length || !countries.length)
          throw Error("请选择商店并填写关键词");
        const r = await api(this.base + "/batch", { terms, countries });
        this.modal = "";
        this.picked = [];
        this.tab = "keys";
        this.q = "";
        this.min = {};
        this.max = {};
        this.state = "";
        this.selectedTags = [];
        this.country = countries[0];
        this.allStores = countries.length > 1;
        await this.loadKeys();
        const fresh = new Set(terms.map((t) => t.toLowerCase()));
        if (r.added)
          await this.update(
            this.keys.filter(
              (k) =>
                !k.updated &&
                countries.includes(k.country) &&
                fresh.has(k.term.toLowerCase()),
            ),
          );
        this.message =
          "新增 " + r.added + "，跳过 " + r.skipped + "。" + this.message;
      });
    },
    async action(action, ids = this.checked.map((k) => k.id)) {
      await this.guard(async () => {
        if (
          action === "delete" &&
          !confirm("永久删除 " + ids.length + " 个关键词和历史？")
        )
          return;
        await api(this.base + "/batch", {
          action,
          ids,
          tag: +this.batchTag || null,
          confirm: true,
        });
        this.modal = "";
        await this.loadKeys();
      });
    },
    openCopy(m) {
      this.migrate = m;
      this.error = "";
      this.destination = m ? this.apps.find((a) => a.app_id > 0)?.id : id;
      this.markets = [];
      this.storeQuery = "";
      this.modal = "copy";
    },
    async copyTo() {
      await this.guard(async () => {
        if (!this.destination || (!this.migrate && !this.markets.length))
          throw Error("请选择目标应用及商店");
        const r = await api("apps/" + this.destination + "/batch", {
          source: id,
          ids: this.migrate ? [] : this.checked.map((k) => k.id),
          countries: this.migrate ? [] : this.markets,
        });
        this.modal = "";
        await this.loadKeys();
        this.message = "已复制 " + r.added + "，跳过 " + r.skipped + "。";
      });
    },
    edit(k) {
      this.error = "";
      this.current = k;
      this.note = k.note;
      this.editTags = k.tags.map((t) => String(t.id));
      this.modal = "edit";
    },
    async saveEdit() {
      await this.guard(async () => {
        await api(
          "keywords/" + this.current.id,
          { note: this.note, tag_ids: this.editTags.map(Number) },
          "PATCH",
        );
        this.modal = "";
        await this.loadKeys();
      });
    },
    async saveTag(t) {
      await this.guard(async () => {
        await api(
          t ? "tags/" + t.id : "tags",
          t || { name: this.newTag, color: this.color },
          t ? "PUT" : "POST",
        );
        this.newTag = "";
        await this.loadKeys();
      });
    },
    async deleteTag(t) {
      if (confirm("仅删除标签，保留关键词？"))
        await this.guard(async () => {
          await api("tags/" + t.id, undefined, "DELETE");
          await this.loadKeys();
        });
    },
    share() {
      const perPage = 20;
      const canvas = document.createElement("canvas");
      canvas.width = 1120;
      canvas.height = 170 + 52 * Math.min(perPage, this.checked.length);
      const ctx = canvas.getContext("2d");
      const dark = this.shareDark;
      ctx.fillStyle = dark ? "#151528" : "#f8f7ff";
      ctx.fillRect(0, 0, 1120, canvas.height);
      ctx.fillStyle = dark ? "#c3baff" : "#5745c7";
      ctx.font = "bold 31px sans-serif";
      ctx.fillText(this.app.name, 48, 62, 780);
      ctx.fillText("TideSonar", 895, 62);
      ctx.font = "22px sans-serif";
      const row = (y, list) =>
        list.forEach((s, i) =>
          ctx.fillText(s, [48, 565, 720, 855, 985][i], y, i === 0 ? 490 : 125),
        );
      row(122, ["关键词", "商店", "排名", "趋势", "难度"]);
      ctx.fillStyle = dark ? "#ffffff" : "#25213c";
      this.checked
        .slice(0, perPage)
        .forEach((k, i) =>
          row(174 + i * 52, [
            k.term,
            k.country.toUpperCase(),
            k.current_rank || "—",
            this.delta(k),
            k.difficulty ?? "—",
          ]),
        );
      const a = document.createElement("a");
      a.href = canvas.toDataURL();
      a.download = "TideSonar.png";
      a.click();
    },
    async copyText(list) {
      await this.guard(async () => {
        await navigator.clipboard.writeText(list.join(","));
        this.message = "已复制 " + list.length + " 项";
      });
    },
    async sequence(items, fn) {
      if (this.busy) return;
      this.cancel = false;
      let n = 0,
        fail = [];
      try {
        for (const k of items) {
          if (this.cancel) break;
          this.busy =
            "正在查询 " + ++n + " / " + items.length + " · " + (k.term || k);
          try {
            await fn(k);
          } catch (e) {
            fail.push((k.term || k) + " " + e.message);
          }
          if (n < items.length && !this.cancel)
            await new Promise((r) => setTimeout(r, 3000));
        }
      } finally {
        this.busy = "";
      }
      if (id) await this.loadKeys();
      this.message =
        "完成 " +
        (n - fail.length) +
        " 项，失败 " +
        fail.length +
        "，未执行 " +
        (items.length - n) +
        "。" +
        (fail[0] || "");
    },
    async update(items, manual = false) {
      await this.sequence(
        items.filter((k) => manual || k.is_active),
        (k) => api("rankings/keywords/" + k.id + "/track", {}),
      );
    },
    async trend(k) {
      await this.guard(async () => {
        this.current = k;
        this.modal = "trend";
        localStorage.chartPeriod = this.chartPeriod;
        const data = (
          await api(
            "rankings/keywords/" + k.id + "/trend?days=" + this.chartPeriod,
          )
        ).data;
        const map = new Map(data.map((d) => [d.date, d.rank ?? 201])),
          labels = [],
          ranks = data.filter((d) => d.rank).map((d) => d.rank);
        if (data.length)
          for (let n = Date.parse(data[0].date); n <= Date.now(); n += 86400000)
            labels.push(new Date(n).toISOString().slice(0, 10));
        this.stats = data.length
          ? "检查 " +
            data.length +
            " 天 · 上榜 " +
            ranks.length +
            " 天" +
            (ranks.length
              ? " · 最佳 #" +
                Math.min(...ranks) +
                " · 均值 " +
                (ranks.reduce((a, b) => a + b) / ranks.length).toFixed(1)
              : "")
          : "所选周期暂无记录";
        await this.$nextTick();
        plot(
          "rankPlot",
          labels,
          labels.map((l) => map.get(l) ?? null),
          "排名",
          true,
        );
      });
    },
    openTransfer() {
      this.error = "";
      this.destination = id;
      this.preview = null;
      this.override = false;
      this.modal = "csv";
    },
    async importCsv(preview) {
      await this.guard(async () => {
        const file = this.$refs.csv.files[0];
        if (!file) throw Error("请选择 CSV");
        const data = await api(
          "apps/" +
            this.destination +
            "/keywords/import?" +
            qs({ preview, country: this.override ? this.country : "" }),
          await file.text(),
        );
        if (preview) this.preview = data;
        else {
          this.modal = "";
          await this.loadKeys();
          this.message = "已导入 " + data.added + "，跳过 " + data.skipped;
        }
      });
    },

    appleId() {
      const raw = String(this.target).trim();
      return Number(raw.match(/(?:^|\/id)(\d+)(?:[/?#]|$)/)?.[1] || 0);
    },
    params(k) {
      return {
        term: k.term,
        country: k.country,
        platform: this.app.platform || "ios",
      };
    },
    async discover() {
      if (this.mode === "search" || this.mode === "extract") {
        if (!this.seed.trim()) {
          this.message = "请输入关键词";
          return;
        }
        await this.ranking(
          { term: this.seed.trim(), country: this.country },
          true,
        );
        if (this.mode === "extract" && !this.error) await this.extract();
        return;
      }
      const v = ++version;
      await this.guard(async () => {
        if (this.mode === "reverse" && !this.appleId())
          throw Error("请输入 App Store 链接或数字 ID");
        this.busy = "正在反查…";
        this.ideas = [];
        this.picked = [];
        try {
          const rows = await api(
            "discover?" +
              qs({
                ...this.params({ term: this.seed, country: this.country }),
                app_id: this.mode === "hot" ? 0 : this.appleId(),
                category: this.mode === "hot" ? this.category : "",
                hot: this.mode === "hot",
                ai: this.mode === "reverse" && this.ai,
              }),
          );
          if (v === version) {
            this.ideas = rows;
            if (!rows.length)
              this.message =
                this.mode === "hot"
                  ? "该商店和分类还没有导入热度。"
                  : "没有可用记录，检查商店或应用 ID。";
          }
        } finally {
          this.busy = "";
        }
      });
    },
    async ranking(k, refresh = false, keep = false) {
      await this.guard(async () => {
        if (!keep) this.rankLang = "";
        this.current = k;
        this.modal = "ranking";
        this.ranked = [];
        this.rankInfo = "正在读取榜单…";
        const result = await api(
          "keyword-insights?" +
            qs({ ...this.params(k), refresh, lang: this.rankLang }),
        );
        this.ranked = result.apps;
        this.rankInfo =
          k.country.toUpperCase() +
          " · " +
          this.time(result.checked) +
          " · " +
          result.apps.length +
          " 个应用 · 估算难度 " +
          (result.difficulty ?? "—");
      });
    },
    spy(a) {
      this.modal = "";
      this.mode = "reverse";
      this.tab = "discover";
      this.target = a.app_id;
      this.country = this.current.country;
      this.seed = "";
      this.discover();
    },
    async extract() {
      await this.guard(async () => {
        const rows = await api(
          "discover?" + qs({ ...this.params(this.current), extract: true }),
        );
        this.modal = "";
        this.mode = "extract";
        this.tab = "discover";
        this.country = this.current.country;
        this.seed = this.current.term;
        this.ideas = rows;
        this.picked = [];
      });
    },
    async validateIdeas() {
      const appId = this.mode === "reverse" ? this.appleId() : this.app.app_id;
      const code = this.country;
      await this.sequence(
        this.visibleIdeas.filter((k) => this.chosen.includes(k.term)),
        async (k) => {
          let r = await api(
            "keyword-insights?" +
              qs({ ...this.params(k), country: code, refresh: true }),
          );
          k.difficulty = r.difficulty;
          k.total = r.apps.length;
          k.rank = r.apps.find((a) => a.app_id === appId)?.rank;
          k.reason = k.rank
            ? "已实测上榜"
            : appId > 0
              ? "本次未上榜"
              : "已查询";
        },
      );
    },
    async saveTimes() {
      await this.guard(async () => {
        this.settings = await api(
          "settings/schedule",
          this.settings.times,
          "PUT",
        );
        this.message = "已保存每日更新时间";
      });
    },
    async toggleMcp() {
      await this.guard(async () => {
        this.settings = await api(
          "settings/mcp?enabled=" + !this.settings.mcp,
          {},
        );
      });
    },
    async upload(type) {
      await this.guard(async () => {
        const f = this.$refs[type].files[0];
        if (!f) throw Error("请选择文件");
        if (type === "restore" && !confirm("将备份恢复到当前空数据库？"))
          return;
        const r = await api(
          type === "scores" ? "popularity/import" : "restore",
          await f.text(),
        );
        if (r.restored) location.href = "/apps";
        else {
          await this.loadKeys();
          this.message = "已导入 " + r.added + " 条热度记录";
        }
      });
    },
    async translate() {
      await this.guard(async () => {
        this.translated = (
          await api("translate", {
            text: this.phrase,
            target_lang: this.language,
          })
        ).translations[0].text;
      });
    },
    async hover(k, el) {
      if (!this.autoTranslate || !this.settings.deepl) return;
      const key = "en:" + k.term;
      try {
        translations[key] ??= (
          await api("translate", { text: k.term })
        ).translations[0].text;
        el.title = translations[key];
      } catch (e) {
        el.title = e.message;
      }
    },
    get status() {
      return this.job.total
        ? (this.job.running ? "更新中" : "已结束") +
            " " +
            this.job.done +
            "/" +
            this.job.total +
            " · 保存 " +
            this.job.saved +
            " · 不可用 " +
            this.job.unavailable.length +
            " · 失败 " +
            Object.keys(this.job.errors).length
        : "点击更新，或在服务运行时按设置的时间自动采集。";
    },
    async scan(countries, stop = false) {
      await this.guard(async () => {
        this.job = await api(this.base + "/ratings?stop=" + stop, countries);
        this.readRatings();
      });
    },
    async readRatings() {
      clearTimeout(timer);
      await this.guard(async () => {
        const r = await api(this.base + "/ratings");
        this.history = r.history;
        this.job = r.job || {};
        this.drawRatings();
        if (this.job.running && this.tab === "ratings")
          timer = setTimeout(() => this.readRatings(), 3000);
      });
    },
    async resetRatings() {
      if (confirm("清除此应用全部评分历史并重新扫描？无法撤销。"))
        await this.guard(async () => {
          await api(this.base + "/ratings?confirm=true", undefined, "DELETE");
          await this.scan([]);
        });
    },
    drawRatings() {
      const latest = new Map(),
        grouped = new Map(),
        days = [],
        baseline = new Map();
      const average = (rows) => {
        let count = 0,
          sum = 0;
        for (const r of rows)
          if (r.average != null) {
            sum += r.count * r.average;
            count += r.count;
          }
        return count ? sum / count : null;
      };
      for (const item of this.history) {
        if (
          (this.ratingStore && this.ratingStore !== item.country) ||
          (this.end && item.day > this.end)
        )
          continue;
        if (!grouped.has(item.day)) grouped.set(item.day, []);
        grouped.get(item.day).push(item);
      }
      for (const [day, rows] of grouped) {
        let diff = 0,
          compared = 0;
        const previous = [],
          current = [];
        for (const r of rows) {
          const p = latest.get(r.country);
          if (p) {
            diff += r.count - p.count;
            compared++;
            previous.push(p);
            current.push(r);
          }
          if (!baseline.has(r.country) || (this.start && day < this.start))
            baseline.set(r.country, r.count);
          latest.set(r.country, {
            ...r,
            diff: p ? r.count - p.count : null,
            change:
              r.average != null && p?.average != null
                ? r.average - p.average
                : null,
          });
        }
        if (this.start && day < this.start) continue;
        const all = [...latest.values()],
          a = average(current),
          b = average(previous);
        days.push({
          day,
          count: all.reduce((n, r) => n + r.count, 0),
          average: average(all),
          diff: compared ? diff : null,
          change: a != null && b != null ? a - b : null,
        });
      }
      this.days = days;
      this.ratingRows = [...latest.values()].sort((a, b) => b.count - a.count);
      const last = days.at(-1);
      if (!last) this.ratingRows = [];
      this.summary = [
        ["累计评分", last?.count ?? "—"],
        ["加权均分", last?.average?.toFixed(2) ?? "—"],
        [
          "区间净增",
          last
            ? this.signed(
                this.ratingRows.reduce(
                  (n, r) => n + r.count - baseline.get(r.country),
                  0,
                ),
              )
            : "—",
        ],
        ["有评分商店", this.ratingRows.filter((r) => r.count).length],
        ["最后记录", last?.day || "—"],
      ];
      this.$nextTick(() =>
        plot(
          "ratingsPlot",
          days.map((r) => r.day),
          days.map((r) => r[this.metric]),
          this.metric === "count" ? "评分总数" : "平均分",
        ),
      );
    },
  };
}
