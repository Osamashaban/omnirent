!(function () {
  "use strict";
  var e = {
      trialDays: 14,
      trialPlan: "growth",
      cardRequired: !1,
      pausedReadOnlyDays: 30,
      currency: "EGP",
      // Fallback when live settings (config.json) can't load: the plans and
      // card lines as last published, with prices left as "coming soon".
      features: [{"key": "calendar", "en": "Calendar for all apartments and platforms", "ar": "تقويم لكل الشقق والمنصات"}, {"key": "platforms", "en": "50+ booking platforms, including Airbnb and Booking.com", "ar": "أكثر من 50 منصة حجز، منها Airbnb وBooking.com"}, {"key": "bulk", "en": "Prices and rules in bulk", "ar": "الأسعار والقواعد دفعة واحدة"}, {"key": "bookings", "en": "Bookings list and Airbnb requests", "ar": "قائمة الحجوزات وطلبات Airbnb"}, {"key": "direct", "en": "Direct bookings with cash and Instapay", "ar": "حجوزات مباشرة مع الدفع نقداً وإنستاباي"}, {"key": "alerts", "en": "Double-booking alerts", "ar": "تنبيه الحجز المزدوج"}, {"key": "identical", "en": "Identical apartments and linked rooms", "ar": "شقق متطابقة وغرف مرتبطة", "for": "apartment"}, {"key": "guests", "en": "Guest list and profiles", "ar": "قائمة الضيوف وملفاتهم"}, {"key": "support", "en": "Help on WhatsApp", "ar": "مساعدة على واتساب"}, {"key": "onboarding", "en": "Set-up done with you", "ar": "نجهّز حسابك معك"}, {"key": "beds", "en": "Dorm beds sold one by one", "ar": "بيع الأسرّة في الغرف المشتركة سريراً سريراً", "for": "bed"}, {"key": "perperson", "en": "Per-person and occupancy prices", "ar": "أسعار لكل شخص وحسب عدد الضيوف", "for": "bed"}, {"key": "groups", "en": "Group bookings across rooms and beds", "ar": "حجوزات المجموعات على عدة غرف وأسرّة", "for": "bed"}, {"key": "hostelworld", "en": "Hostelworld connection", "ar": "الربط مع Hostelworld", "for": "bed"}],
      plans: [{"ar": "فردي", "en": "Solo", "id": "solo", "cta": "trial", "unit": "apartment", "for_ar": "شقة أو شقتان", "for_en": "One or two apartments", "status": "live", "include": ["calendar", "platforms", "bulk", "bookings", "direct", "alerts", "support"], "modules": {"waAlerts": true, "team": 1, "reviews": false}, "maxUnits": 2, "minUnits": 1, "highlight": false, "pricePerUnit": null}, {"ar": "نمو", "en": "Growth", "id": "growth", "cta": "trial", "unit": "apartment", "for_ar": "من 3 إلى 30 شقة", "for_en": "3 to 30 apartments", "status": "live", "include": ["calendar", "platforms", "bulk", "bookings", "direct", "alerts", "identical", "guests", "support"], "modules": {"waAlerts": true, "team": 10, "reviews": false}, "maxUnits": 30, "minUnits": 1, "highlight": true, "pricePerUnit": null}, {"ar": "أعمال", "en": "Business", "id": "business", "cta": "talk", "unit": "apartment", "for_ar": "أكثر من 30 شقة", "for_en": "More than 30 apartments", "status": "live", "include": ["calendar", "platforms", "bulk", "bookings", "direct", "alerts", "identical", "guests", "support", "onboarding"], "modules": {"waAlerts": true, "team": 0, "reviews": true}, "maxUnits": null, "minUnits": 31, "highlight": false, "pricePerUnit": null}, {"ar": "هوستل", "en": "Hostel", "id": "hostel", "cta": "trial", "unit": "bed", "for_ar": "أسرّة في غرف مشتركة وغرف خاصة", "for_en": "Dorms and private rooms", "status": "live", "include": ["calendar", "platforms", "bulk", "bookings", "direct", "alerts", "support", "onboarding", "beds", "perperson", "groups", "hostelworld"], "modules": {"waAlerts": true, "team": 3, "reviews": false}, "maxUnits": null, "minUnits": null, "highlight": false, "pricePerUnit": null}],
      appUrl: "#",
      signInUrl: "#",
      leadsEndpoint: "",
      apiBase: "",
    },
    t = e,
    n = "ar",
    a = function (e) {
      try {
        return localStorage.getItem(e);
      } catch (e) {
        return null;
      }
    },
    r = function (e, t) {
      try {
        localStorage.setItem(e, t);
      } catch (e) {}
    },
    i = function (e, t) {
      return (t || document).querySelector(e);
    },
    o = function (e, t) {
      return Array.prototype.slice.call((t || document).querySelectorAll(e));
    },
    l =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    s = {
      cal: '<path d="M8 2v4M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/>',
      bulk: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
      list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
      phone:
        '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
      alert:
        '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
      copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>',
    };
  var c = {
    Airbnb: "#FF5A5F",
    "Booking.com": "#003580",
    Agoda: "#5B2D90",
    Expedia: "#1E243A",
    Vrbo: "#3B5998",
    "Trip.com": "#287DFA",
    Hostelworld: "#F15A22",
    "Google Vacation Rentals": "#4285F4",
    Hopper: "#FA4D5E",
    HotelTonight: "#7B2FF7",
    Despegar: "#3C1E6E",
    MakeMyTrip: "#E4352A",
    Traveloka: "#1BA0E2",
  };
  function u(e) {
    return (
      '<span class="chip"><i style="background:' +
      (c[e] || "#5F5E58") +
      '">' +
      h(
        (function (e) {
          var t = e
            .replace(/[^A-Za-z0-9 ]/g, " ")
            .trim()
            .split(/\s+/);
          return (
            t.length > 1 && "Booking.com" !== e
              ? t[0][0] + t[1][0]
              : e.slice(0, "Agoda" === e ? 2 : 1)
          )
            .toUpperCase()
            .replace("AG", "Ag");
        })(e),
      ) +
      "</i>" +
      h(e) +
      "</span>"
    );
  }
  function d(e) {
    var a = I18N[n][e];
    return (
      null == a && (a = I18N.en[e]),
      "string" != typeof a
        ? a
        : a
            .replace(/\{n\}/g, t.trialDays)
            .replace(/\{d\}/g, t.pausedReadOnlyDays)
            .replace(/\{p\}/g, t.platformCount || 50)
    );
  }
  function p(e) {
    return new Intl.NumberFormat("ar" === n ? "ar-EG" : "en-EG").format(e);
  }
  function f(e) {
    return "ar" === n ? p(e) + " ج.م" : "EGP " + p(e);
  }
  function h(e) {
    return String(e).replace(/[&<>"]/g, function (e) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[e];
    });
  }
  function v() {
    return "signup.html?lang=" + n;
  }
  function m() {
    var e = I18N[n];
    ((document.documentElement.lang = n),
      (document.documentElement.dir = e.dir),
      (document.title = e.title),
      o("[data-t]").forEach(function (e) {
        var n =
          t.cardRequired && e.dataset.cardkey ? e.dataset.cardkey : e.dataset.t;
        e.textContent = d(n);
      }),
      o("[data-href]").forEach(function (e) {
        e.href = t[e.dataset.href] || "#";
      }),
      o("[data-signup]").forEach(function (e) {
        e.href = v();
      }));
    var a = i("[data-menu]");
    a && a.setAttribute("aria-label", d("nav_menu"));
    var r = t.featuredPlatforms || [];
    Math.max(0, (t.platformCount || 50) - r.length);
    ((i("#chips").innerHTML =
      r.map(u).join("") +
      '<span class="chip"><i style="background:#27500A">' +
      ("ar" === n ? "م" : "D") +
      "</i>" +
      h(d("direct")) +
      '</span><button type="button" class="chip more" data-plats>' +
      h(d("plat_more")) +
      "</button>"),
      (i("#seeAll").textContent = d("see_all")),
      x(),
      (i("#before").innerHTML = [1, 2, 3, 4]
        .map(function (e) {
          return (
            '<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg><span>' +
            h(d("b" + e)) +
            "</span></li>"
          );
        })
        .join("")),
      (i("#after").innerHTML = [1, 2, 3, 4]
        .map(function (e) {
          return "<li>" + l + "<span>" + h(d("a" + e)) + "</span></li>";
        })
        .join("")));
    ((i("#feats").innerHTML = ["cal", "bulk", "list", "phone", "alert", "copy"]
      .map(function (e, t) {
        return (
          '<article class="card"><span class="ic">' +
          ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
            s[e] +
            "</svg></span><h3>") +
          h(d("f" + (t + 1) + "t")) +
          "</h3><p>" +
          h(d("f" + (t + 1) + "d")) +
          "</p></article>"
        );
      })
      .join("")),
      (i("#steps").innerHTML = [1, 2, 3, 4]
        .map(function (e) {
          return (
            '<article class="step"><span class="num">' +
            e +
            "</span><h3>" +
            h(d("s" + e + "t")) +
            "</h3><p>" +
            h(d("s" + e + "d")) +
            '</p><span class="t">' +
            h(d("s" + e + "m")) +
            "</span></article>"
          );
        })
        .join("")),
      (i("#whoGrid").innerHTML = [1, 2, 3]
        .map(function (e) {
          var t = 3 === e;
          return (
            '<article class="card"><h3>' +
            h(d("w" + e + "t")) +
            "</h3><p>" +
            h(d("w" + e + "d")) +
            '</p><a class="tag" href="' +
            v() +
            (t ? "&type=hostel&plan=hostel" : "") +
            '">' +
            h(d("w" + e + "b")) +
            "</a></article>"
          );
        })
        .join("")),
      (i("#faqList").innerHTML = [1, 2, 3, 4, 5, 6, 7]
        .map(function (e) {
          var n = 1 === e && t.cardRequired ? "a1q_card" : "a" + e + "q";
          return (
            "<details><summary>" +
            h(d("q" + e)) +
            "</summary><p>" +
            h(d(n)) +
            "</p></details>"
          );
        })
        .join("")),
      g(),
      C(),
      w(!0),
      (i("#calLive").textContent = "ar" === n ? "متزامن الآن" : "Live sync"));
  }
  function g() {
    var e = +i("#unitRange").value;
    i("#unitOut").textContent = p(e);
    var a = t.plans.filter(function (e) {
      return e.id === t.trialPlan;
    })[0] ||
      t.plans[0] || { en: "", ar: "" };
    ((i("#trialT").textContent = d("price_trial_t")),
      (i("#trialD").textContent =
        (t.cardRequired ? d("price_trial_d_card") : d("price_trial_d")) +
        " " +
        d("price_trial_plan").replace("{plan}", a[n] || "")),
      (i("#plans").innerHTML = t.plans
        .map(function (a) {
          var r = "bed" === a.unit,
            i = "soon" === a.status,
            o =
              r ||
              (e >= (a.minUnits || 1) &&
                (null == a.maxUnits || e <= a.maxUnits)),
            s =
              null != a.pricePerUnit
                ? "<b>" +
                  f(a.pricePerUnit) +
                  "</b><span>" +
                  h(d(r ? "price_month_bed" : "price_month")) +
                  "</span>"
                : "talk" !== a.cta || i
                  ? '<b class="soon">' + h(d("price_soon")) + "</b>"
                  : '<b class="soon">' + h(d("price_from")) + "</b>",
            c = r
              ? h(d("price_any"))
              : null != a.pricePerUnit && o
                ? h(
                    d("price_total")
                      .replace("{u}", p(e))
                      .replace("{t}", f(a.pricePerUnit * e)),
                  )
                : "",
            u = t.features
              .filter(function (e) {
                return !e.for || e.for === (a.unit || "apartment");
              })
              .map(function (e) {
                var t = a.include.indexOf(e.key) >= 0;
                return (
                  '<li class="' +
                  (t ? "y" : "n") +
                  '">' +
                  (t
                    ? l
                    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12"/></svg>') +
                  "<span>" +
                  h(e[n]) +
                  '<span class="sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"> (' +
                  h(d(t ? "price_inc" : "price_exc")) +
                  ")</span></span></li>"
                );
              })
              .join(""),
            m = i
              ? '<button class="btn btn-sec" type="button" data-lead data-type="1">' +
                h(d("price_early")) +
                "</button>"
              : "talk" === a.cta
                ? '<button class="btn btn-sec" type="button" data-lead>' +
                  h(d("price_ask")) +
                  "</button>"
                : '<a class="btn ' +
                  (a.highlight ? "btn-pri" : "btn-sec") +
                  '" href="' +
                  v() +
                  "&plan=" +
                  encodeURIComponent(a.id) +
                  (r ? "&type=hostel" : "") +
                  '">' +
                  h(d("price_cta")) +
                  "</a>";
          return (
            '<article class="plan' +
            (a.highlight ? " hl" : "") +
            '"' +
            (o ? "" : ' style="opacity:.6"') +
            ">" +
            (a.highlight
              ? '<span class="badge">' + h(d("price_popular")) + "</span>"
              : i
                ? '<span class="badge soon">' +
                  h(d("price_soon_badge")) +
                  "</span>"
                : "") +
            "<h3>" +
            h(a[n]) +
            '</h3><p class="for">' +
            h(a["for_" + n] || "") +
            '</p><div class="price">' +
            s +
            '</div><p class="tot">' +
            c +
            "</p><ul>" +
            u +
            "</ul>" +
            m +
            "</article>"
          );
        })
        .join("")),
      o("[data-lead]").forEach(function (e) {
        e.onclick = function (t) {
          var n;
          (t.preventDefault(),
            (n = "1" === e.dataset.type),
            (H = document.activeElement),
            (i("#lType").value = n ? "1" : "0"),
            (i("#lUnits").value = ""),
            C(),
            (i("#leadForm").hidden = !1),
            (i("#leadDone").hidden = !0),
            i("#leadDlg").classList.add("open"),
            setTimeout(function () {
              i("#lName").focus();
            }, 30));
        };
      }));
  }
  var b = [
    ["A", "#FF5A5F", 16, 16, "Airbnb"],
    ["B", "#003580", 84, 14, "Booking.com"],
    ["Ag", "#5B2D90", 92, 56, "Agoda"],
    ["E", "#1E243A", 76, 90, "Expedia"],
    ["V", "#3B5998", 50, 5, "Vrbo"],
    ["H", "#F15A22", 22, 88, "Hostelworld"],
    ["", "#27500A", 6, 50, ""],
    ["+50", "#5F5E58", 50, 96, ""],
  ];
  function y() {
    var e = i("#diagram");
    ((i("svg.lines", e).innerHTML = b
      .map(function (e, t) {
        return (
          '<line id="ln' +
          t +
          '" x1="50" y1="50" x2="' +
          e[2] +
          '" y2="' +
          e[3] +
          '" vector-effect="non-scaling-stroke"/>'
        );
      })
      .join("")),
      o(".node", e).forEach(function (e) {
        e.remove();
      }),
      b.forEach(function (a, r) {
        var i = document.createElement("div");
        ((i.className = "node"),
          (i.id = "nd" + r),
          (i.style.background = a[1]),
          (i.style.left = a[2] + "%"),
          (i.style.top = a[3] + "%"),
          (i.innerHTML =
            (a[0] || ("ar" === n ? "م" : "D")) +
            '<span class="ok"></span>' +
            ("+50" === a[0]
              ? ""
              : "<small>" +
                h(a[4] || d("direct").split(" (")[0]) +
                "</small>")),
          "+50" === a[0] &&
            (i.classList.add("plus"),
            (i.textContent = "+" + (t.platformCount || 50))),
          e.appendChild(i));
      }));
  }
  var L = 0;
  function k() {
    var e = L % (b.length + 2);
    if (e < b.length) {
      var t = i("#nd" + e),
        n = i("#ln" + e);
      (t &&
        (t.classList.add("on", "ping"),
        setTimeout(function () {
          t.classList.remove("ping");
        }, 300)),
        n && n.classList.add("on"));
    } else
      e === b.length + 1 &&
        (o("#diagram .node").forEach(function (e) {
          e.classList.remove("on");
        }),
        o("#diagram line").forEach(function (e) {
          e.classList.remove("on");
        }));
    L++;
  }
  var M = 10,
    E = 0,
    _ = [
      {
        row: 0,
        from: 1,
        n: 3,
        c: "#FF5A5F",
        g: { ar: "عمر", en: "Omar" },
        ev: "demo_ev1",
        plat: ["A", "#FF5A5F"],
      },
      { ok: "demo_ev2" },
      {
        row: 1,
        from: 4,
        n: 2,
        c: "#003580",
        g: { ar: "سارة", en: "Sara" },
        ev: "demo_ev3",
        plat: ["B", "#003580"],
      },
      { ok: "demo_ev4" },
    ];
  function w(e) {
    for (
      var t =
          "ar" === n
            ? ["أحد", "إثن", "ثلا", "أرب", "خمي", "جمع", "سبت"]
            : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        a = new Date(),
        r = '<tr><th class="u"></th>',
        o = 0;
      o < M;
      o++
    ) {
      var l = new Date(a.getTime() + 864e5 * o);
      r += "<th>" + t[l.getDay()] + "<br>" + p(l.getDate()) + "</th>";
    }
    var s = [["demo_unit1"], ["demo_unit2"]]
      .map(function (e, t) {
        for (
          var n =
              '<tr><td class="u">' +
              h(d(e[0]).split(" · ")[0]) +
              "<small>" +
              h(d(e[0]).split(" · ")[1] || "") +
              "</small></td>",
            a = 0;
          a < M;
          a++
        )
          n += '<td id="c' + t + "_" + a + '"></td>';
        return n + "</tr>";
      })
      .join("");
    ((i("#cal").innerHTML =
      "<thead>" + r + "</tr></thead><tbody>" + s + "</tbody>"),
      e && ((E = 0), (i("#feed").innerHTML = "")));
  }
  function T() {
    var e = _[E % _.length];
    if (
      (E % _.length === 0 && E > 0 && (w(!0), (E = 0), (e = _[0])),
      null != e.row)
    ) {
      for (var t = 0; t < e.n; t++) {
        var a = i("#c" + e.row + "_" + (e.from + t));
        a &&
          ((a.className = "bk pop" + (0 === t ? " first" : "")),
          a.style.setProperty("--c", e.c),
          0 === t && a.setAttribute("data-g", e.g[n]));
      }
      A(
        '<i style="background:' +
          e.plat[1] +
          '">' +
          e.plat[0] +
          "</i><span>" +
          h(d(e.ev)) +
          "</span>",
        !1,
      );
    } else
      A(
        "<i>" +
          l.replace("<svg", '<svg width="14" height="14"') +
          "</i><span>" +
          h(d(e.ok)) +
          "</span>",
        !0,
      );
    E++;
  }
  function A(e, t) {
    var n = i("#feed"),
      a = document.createElement("div");
    for (
      a.className = "ev" + (t ? " ok" : ""),
        a.innerHTML = e,
        n.appendChild(a),
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            a.classList.add("show");
          });
        });
      n.children.length > 4;
    )
      n.removeChild(n.firstChild);
  }
  function x() {
    var e = ((i("#platQ") || {}).value || "").trim().toLowerCase(),
      a = !1;
    ((i("#platList").innerHTML = (t.platformGroups || [])
      .map(function (t) {
        var r = t.items.filter(function (t) {
          return !e || t.toLowerCase().indexOf(e) >= 0;
        });
        return r.length
          ? ((a = !0),
            "<section><h3>" +
              h(t[n] || t.en) +
              " <span>" +
              p(r.length) +
              '</span></h3><div class="chips start">' +
              r.map(u).join("") +
              "</div></section>")
          : "";
      })
      .join("")),
      (i("#platNone").hidden = a));
  }
  function D() {
    (i("#platDlg").classList.remove("open"), H && H.focus());
  }
  var F = [];
  function C() {
    var e = i("#lCity"),
      t = i("#lUnits"),
      a = e.value,
      r = t.value;
    ((e.innerHTML =
      '<option value="">' +
      h(d("choose")) +
      "</option>" +
      I18N[n].cities
        .map(function (e, t) {
          return '<option value="' + t + '">' + h(e) + "</option>";
        })
        .join("")),
      (e.value = a));
    var l = i("#lType"),
      s = l.value || "0";
    ((l.innerHTML = I18N[n].types
      .map(function (e, t) {
        return '<option value="' + t + '">' + h(e) + "</option>";
      })
      .join("")),
      (l.value = s));
    var c = "1" === s;
    ((i('label[for="lUnits"]').textContent = d(c ? "l_units_beds" : "l_units")),
      (t.innerHTML =
        '<option value="">' +
        h(d("choose")) +
        "</option>" +
        I18N[n][c ? "units_beds" : "units"]
          .map(function (e, t) {
            return '<option value="' + t + '">' + h(e) + "</option>";
          })
          .join("")),
      (t.value = r),
      (i("#lPlats").innerHTML = I18N[n].plats
        .map(function (e, t) {
          return (
            '<button type="button" class="pill" aria-pressed="' +
            (F.indexOf(t) >= 0) +
            '" data-i="' +
            t +
            '">' +
            h(e) +
            "</button>"
          );
        })
        .join("")),
      o("#lPlats .pill").forEach(function (e) {
        e.onclick = function () {
          var t = +e.dataset.i,
            n = F.indexOf(t);
          (n >= 0 ? F.splice(n, 1) : F.push(t),
            e.setAttribute("aria-pressed", n < 0));
        };
      }));
  }
  function j(e, t) {
    var n = t.replace(/\D/g, "");
    return "+20" === e
      ? ((n = (n = n.replace(/^20/, "")).replace(/^0/, "")),
        /^1[0125]\d{8}$/.test(n))
      : n.length >= 8 && n.length <= 10;
  }
  var H = null;
  function I() {
    (i("#leadDlg").classList.remove("open"), H && H.focus());
  }
  function N(e, t) {
    var n = i('[data-f="' + e + '"]');
    return (n && n.classList.toggle("bad", t), t);
  }
  function U(e) {
    (e.preventDefault(), i("#lSendErr").classList.remove("show"));
    var a = i("#lName").value.trim(),
      r = i("#lCc").value,
      o = i("#lMobile").value,
      l = i("#lCity").value,
      s = i("#lUnits").value,
      c = i("#lConsent").checked,
      u =
        (N("name", a.length < 2),
        N("mobile", !j(r, o)),
        N("city", "" === l),
        N("units", "" === s),
        N("consent", !c),
        i(".fld.bad input, .fld.bad select", i("#leadForm")));
    if (u) u.focus();
    else {
      var d = {
          name: a,
          mobile: r + o.replace(/\D/g, "").replace(/^0/, ""),
          city: I18N.en.cities[+l],
          type: I18N.en.types[+i("#lType").value],
          units:
            I18N.en["1" === i("#lType").value ? "units_beds" : "units"][+s],
          platforms: F.map(function (e) {
            return I18N.en.plats[e];
          }),
          message: i("#lMsg").value.trim(),
          lang: n,
          source: "landing",
          at: new Date().toISOString(),
        },
        p = function () {
          ((i("#leadForm").hidden = !0),
            (i("#leadDone").hidden = !1),
            i("#leadForm").reset(),
            (F = []),
            C());
        };
      if (!t.leadsEndpoint) return (console.info("[prototype] lead", d), p());
      var f = i("#leadForm button[type=submit]");
      f.disabled ||
        ((f.disabled = !0),
        fetch(t.leadsEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(d),
        })
          .then(function (e) {
            if (!e.ok) throw 0;
            ((f.disabled = !1), p());
          })
          .catch(function () {
            ((f.disabled = !1), i("#lSendErr").classList.add("show"));
          }));
    }
  }
  function B(l) {
    t = Object.assign({}, e, l || {});
    var s = new URLSearchParams(location.search).get("lang"),
      c = a("omni_lang");
    ((n =
      "en" === s || "ar" === s
        ? s
        : c ||
          ((navigator.language || "ar").toLowerCase().indexOf("ar"), "ar")),
      m(),
      y(),
      (i("[data-lang-toggle]").onclick = function () {
        (r("omni_lang", (n = "ar" === n ? "en" : "ar")), m(), y());
      }));
    var u = i("[data-menu]"),
      d = i("#mm");
    if (
      ((u.onclick = function () {
        var e = d.classList.toggle("open");
        u.setAttribute("aria-expanded", e);
      }),
      o("#mm a").forEach(function (e) {
        e.addEventListener("click", function () {
          (d.classList.remove("open"),
            u.setAttribute("aria-expanded", "false"));
        });
      }),
      (i("#unitRange").oninput = g),
      (i("#lType").onchange = function () {
        ((i("#lUnits").value = ""), C());
      }),
      o("[data-close]").forEach(function (e) {
        e.onclick = I;
      }),
      i("#leadDlg").addEventListener("click", function (e) {
        "leadDlg" === e.target.id && I();
      }),
      document.addEventListener("keydown", function (e) {
        if ("Escape" === e.key) return (I(), void D());
        if ("Tab" === e.key) {
          var t = i(".dlg.open .dlg-box");
          if (t) {
            var n = o(
              "a[href],button:not([disabled]),input,select,textarea",
              t,
            ).filter(function (e) {
              return null !== e.offsetParent;
            });
            if (n.length) {
              var a = n[0],
                r = n[n.length - 1];
              e.shiftKey && document.activeElement === a
                ? (e.preventDefault(), r.focus())
                : e.shiftKey ||
                  document.activeElement !== r ||
                  (e.preventDefault(), a.focus());
            }
          }
        }
      }),
      document.addEventListener("click", function (e) {
        e.target.closest &&
          e.target.closest("[data-plats]") &&
          (e.preventDefault(),
          (H = document.activeElement),
          i("#platDlg").classList.add("open"),
          (i("#platQ").value = ""),
          x(),
          setTimeout(function () {
            i("#platQ").focus();
          }, 30));
      }),
      i("#platQ").addEventListener("input", x),
      o("[data-pclose]").forEach(function (e) {
        e.onclick = D;
      }),
      i("#platDlg").addEventListener("click", function (e) {
        "platDlg" === e.target.id && D();
      }),
      i("#leadForm").addEventListener("submit", U),
      o("#leadForm input, #leadForm select").forEach(function (e) {
        (e.addEventListener("input", function () {
          var t = e.closest(".fld");
          t && t.classList.remove("bad");
        }),
          e.addEventListener("change", function () {
            var t = e.closest(".fld");
            t && t.classList.remove("bad");
          }));
      }),
      window.matchMedia &&
        matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) {
      for (var p = 0; p < b.length; p++) k();
      for (var f = 0; f < _.length; f++) T();
    } else (setInterval(k, 700), T(), setInterval(T, 1800));
  }
  fetch("config.json", { cache: "no-store" })
    .then(function (e) {
      return e.json();
    })
    .then(B)
    .catch(function () {
      B({});
    });
})();
