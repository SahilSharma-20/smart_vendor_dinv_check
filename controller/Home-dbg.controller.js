sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/table/Column",
    "sap/m/Text",
    "sap/m/Label",
    "sap/m/Dialog",
    "sap/m/Button",
    "sap/m/VBox",
    "sap/m/HBox",
    "sap/m/CheckBox",
    "sap/m/ScrollContainer",
    "sap/m/MessageToast",
    "sap/m/Title",
    "sap/ui/core/Item",
    "sap/ui/core/Icon"
], function (
    Controller, JSONModel, Filter, FilterOperator,
    Column, Text, Label, Dialog, Button, VBox, HBox,
    CheckBox, ScrollContainer, MessageToast, Title, Item, Icon
) {
    "use strict";

    // All 37 columns — first 14 visible by default
    var _aColumnDefs = [
        { field: "CHK",                label: "CHK",               width: "60px",  visible: true  },
        { field: "Company Code",       label: "Company Code",      width: "125px", visible: true  },
        { field: "Fiscal Year",        label: "Fiscal Year",       width: "105px", visible: true  },
        { field: "Document No",        label: "Document No",       width: "135px", visible: true  },
        { field: "Doc Date",           label: "Doc Date",          width: "115px", visible: true  },
        { field: "Match ID",           label: "Match ID",          width: "95px",  visible: true  },
        { field: "Match Type",         label: "Match Type",        width: "115px", visible: true  },
        { field: "Match%",             label: "Match %",           width: "95px",  visible: true  },
        { field: "Version-Duplicate",  label: "Version-Dup",       width: "110px", visible: true  },
        { field: "Vendor Invoice",     label: "Vendor Invoice",    width: "175px", visible: true  },
        { field: "Vendor code",        label: "Vendor Code",       width: "120px", visible: true  },
        { field: "Vendor Name",        label: "Vendor Name",       width: "200px", visible: true  },
        { field: "Amount DC",          label: "Amount DC",         width: "120px", visible: true  },
        { field: "Amount LC",          label: "Amount LC",         width: "120px", visible: true  },
        { field: "DOC Type",           label: "Doc Type",          width: "100px", visible: false },
        { field: "Currency",           label: "Currency",          width: "95px",  visible: false },
        { field: "Local Curr",         label: "Local Curr",        width: "105px", visible: false },
        { field: "Created By",         label: "Created By",        width: "130px", visible: false },
        { field: "Created On",         label: "Created On",        width: "120px", visible: false },
        { field: "Created Time",       label: "Created Time",      width: "120px", visible: false },
        { field: "Text",               label: "Text",              width: "200px", visible: false },
        { field: "Clearing Doc",       label: "Clearing Doc",      width: "135px", visible: false },
        { field: "Clearing Date",      label: "Clearing Date",     width: "125px", visible: false },
        { field: "Due Date",           label: "Due Date",          width: "115px", visible: false },
        { field: "Business Area",      label: "Business Area",     width: "125px", visible: false },
        { field: "Posting Key",        label: "Posting Key",       width: "110px", visible: false },
        { field: "Assignment",         label: "Assignment",        width: "120px", visible: false },
        { field: "Ven.State",          label: "Ven. State",        width: "105px", visible: false },
        { field: "Ven.Telephone",      label: "Ven. Telephone",    width: "135px", visible: false },
        { field: "GST No",             label: "GST No",            width: "185px", visible: false },
        { field: "PAN",                label: "PAN",               width: "130px", visible: false },
        { field: "Ven. Bank Account",  label: "Bank Account",      width: "145px", visible: false },
        { field: "Change Date",        label: "Change Date",       width: "120px", visible: false },
        { field: "Run Date",           label: "Run Date",          width: "115px", visible: false },
        { field: "Run By",             label: "Run By",            width: "110px", visible: false },
        { field: "Category",           label: "Category",          width: "120px", visible: false },
        { field: "Comments",           label: "Comments",          width: "180px", visible: false }
    ];

    return Controller.extend("vdic.zfivdic.controller.Home", {

        // ── Lifecycle ──────────────────────────────────────────────────
        onInit: function () {
            this._oDataModel     = new JSONModel();
            this._oAnalysisModel = new JSONModel();

            this.getView().setModel(this._oDataModel,     "vdicData");
            this.getView().setModel(this._oAnalysisModel, "vdicAnalysis");

            this._loadData();
            this._loadAnalysis();
        },

        // ── Data loading ───────────────────────────────────────────────
        _loadData: function () {
            var sUrl = sap.ui.require.toUrl(
                "vdic/zfivdic/model/data/vdic_data.json"
            );
            this._oDataModel.loadData(sUrl)
                .then(this._onDataLoaded.bind(this))
                .catch(function () {
                    this.byId("txtRecordCount").setText(
                        "⚠ vdic_data.json not found — run scripts/convert_excel_to_json.py first."
                    );
                }.bind(this));
        },

        _loadAnalysis: function () {
            var sUrl = sap.ui.require.toUrl(
                "vdic/zfivdic/model/data/vdic_analysis.json"
            );
            this._oAnalysisModel.loadData(sUrl).catch(function () {
                // silently ignore — panel will show friendly message
            });
        },

        _onDataLoaded: function () {
            this._buildTable();
            this._populateFilterDropdowns();
            this._updateRecordCount();
        },

        // ── Build table ────────────────────────────────────────────────
        _buildTable: function () {
            var oTable = this.byId("vdicTable");
            oTable.destroyColumns();

            _aColumnDefs.forEach(function (oDef) {
                oTable.addColumn(new Column({
                    label:          new Label({ text: oDef.label }),
                    template:       new Text({
                                        text:     "{vdicData>" + oDef.field + "}",
                                        wrapping: false
                                    }),
                    width:          oDef.width,
                    visible:        oDef.visible,
                    autoResizable:  true,
                    sortProperty:   oDef.field,
                    filterProperty: oDef.field
                }));
            });

            oTable.bindRows("vdicData>/data");
        },

        // ── Dropdowns ──────────────────────────────────────────────────
        _populateFilterDropdowns: function () {
            var aData = this._oDataModel.getProperty("/data") || [];

            var fnFill = function (sId, sField) {
                var oCombo = this.byId(sId);
                var aVals  = Array.from(
                    new Set(
                        aData
                            .map(function (r) { return String(r[sField] || ""); })
                            .filter(function (v) { return v && v !== "0"; })
                    )
                ).sort();
                aVals.forEach(function (v) {
                    oCombo.addItem(new Item({ key: v, text: v }));
                });
            }.bind(this);

            fnFill("filterCompanyCode",  "Company Code");
            fnFill("filterMatchType",    "Match Type");
            fnFill("filterBusinessArea", "Business Area");
        },

        // ── Record count ───────────────────────────────────────────────
        _updateRecordCount: function () {
            var oBinding = this.byId("vdicTable").getBinding("rows");
            var iTotal   = (this._oDataModel.getProperty("/data") || []).length;
            var iShown   = oBinding ? oBinding.getLength() : iTotal;
            this.byId("txtRecordCount").setText(
                "Showing " + iShown.toLocaleString("en-IN") +
                " of " + iTotal.toLocaleString("en-IN") + " records"
            );
        },

        // ── Filters ────────────────────────────────────────────────────
        onGo: function () {
            var aFilters = [];

            var sCC = this.byId("filterCompanyCode").getSelectedKey();
            if (sCC) aFilters.push(new Filter("Company Code", FilterOperator.EQ, sCC));

            var sDocNo = this.byId("filterDocNo").getValue().trim();
            if (sDocNo) aFilters.push(new Filter("Document No", FilterOperator.Contains, sDocNo));

            var sMT = this.byId("filterMatchType").getSelectedKey();
            if (sMT) aFilters.push(new Filter("Match Type", FilterOperator.EQ, sMT));

            var sBA = this.byId("filterBusinessArea").getSelectedKey();
            if (sBA) aFilters.push(new Filter("Business Area", FilterOperator.EQ, sBA));

            var sFrom = this.byId("filterDateFrom").getValue();
            var sTo   = this.byId("filterDateTo").getValue();
            if (sFrom && sTo) {
                aFilters.push(new Filter("Doc Date", FilterOperator.BT, sFrom, sTo));
            } else if (sFrom) {
                aFilters.push(new Filter("Doc Date", FilterOperator.GE, sFrom));
            } else if (sTo) {
                aFilters.push(new Filter("Doc Date", FilterOperator.LE, sTo));
            }

            var oBinding = this.byId("vdicTable").getBinding("rows");
            if (oBinding) {
                oBinding.filter(
                    aFilters.length ? new Filter({ filters: aFilters, and: true }) : []
                );
                setTimeout(this._updateRecordCount.bind(this), 150);
            }
        },

        onReset: function () {
            this.byId("filterCompanyCode").setSelectedKey("");
            this.byId("filterDocNo").setValue("");
            this.byId("filterMatchType").setSelectedKey("");
            this.byId("filterBusinessArea").setSelectedKey("");
            this.byId("filterDateFrom").setValue("");
            this.byId("filterDateTo").setValue("");

            var oBinding = this.byId("vdicTable").getBinding("rows");
            if (oBinding) {
                oBinding.filter([]);
                setTimeout(this._updateRecordCount.bind(this), 150);
            }
        },

        // ── AI Analysis ────────────────────────────────────────────────
        onAnalyse: function () {
            var oPanel = this.byId("aiSummaryPanel");
            oPanel.setVisible(!oPanel.getVisible());
            if (oPanel.getVisible()) {
                this._renderAnalysis();
            }
        },

        onCloseAnalysis: function () {
            this.byId("aiSummaryPanel").setVisible(false);
        },

        _renderAnalysis: function () {
            var oContainer = this.byId("aiSummaryContent");
            oContainer.destroyItems();

            var oData = this._oAnalysisModel.getData();
            if (!oData || !oData.insights || !oData.insights.length) {
                var oMsg = new Text({
                    text: "No analysis found. Run scripts/analyze_vdic_data.py to generate insights."
                });
                oMsg.addStyleClass("sapUiSmallMargin");
                oContainer.addItem(oMsg);
                return;
            }

            // ── KPI metrics ─────────────────────────────────────────────
            var m    = oData.metrics || {};
            var aKpi = [
                { label: "Total Records",    value: String(m.totalRecords || 0) },
                { label: "Originals",        value: String(m.originalCount || 0) },
                { label: "Duplicates",       value: String(m.duplicateCount || 0) },
                { label: "Match Groups",     value: String(m.uniqueMatchGroups || 0) },
                { label: "Total Amount",     value: m.totalAmountFormatted     || "—" },
                { label: "Duplicate Amt",    value: m.duplicateAmountFormatted || "—" },
                { label: "100% Matches",     value: String(m.perfect100Matches || 0) },
                { label: "Dup %",            value: (m.duplicatePctCount || 0) + "%" },
                { label: "Max Dup Version",  value: String(m.maxDuplicateVersion || 0) }
            ];

            var oMetricsRow = new HBox({ wrap: "Wrap" });
            oMetricsRow.addStyleClass("aiMetricsRow");

            aKpi.forEach(function (oK) {
                var oLbl = new Label({ text: oK.label });
                oLbl.addStyleClass("aiMetricLabel");

                var oVal = new Title({ text: oK.value, titleStyle: "H6" });
                oVal.addStyleClass("aiMetricValue");

                var oCard = new VBox({ items: [oLbl, oVal] });
                oCard.addStyleClass("aiMetricCard");

                oMetricsRow.addItem(oCard);
            });

            oContainer.addItem(oMetricsRow);

            // ── Insights ────────────────────────────────────────────────
            oData.insights.forEach(function (oI) {
                var sIconSrc = oI.severity === "critical" ? "sap-icon://error"
                             : oI.severity === "warning"  ? "sap-icon://warning2"
                             :                              "sap-icon://information";
                var sColor   = oI.severity === "critical" ? "#bb0000"
                             : oI.severity === "warning"  ? "#c44500"
                             :                              "#0064d9";

                var oIcon = new Icon({ src: sIconSrc, color: sColor, size: "1rem" });
                oIcon.addStyleClass("aiInsightIcon");

                var oTxt = new Text({ text: oI.text });
                oTxt.addStyleClass("aiInsightText");

                var oRow = new HBox({ alignItems: "Start", items: [oIcon, oTxt] });
                oRow.addStyleClass("aiInsightRow");
                oRow.addStyleClass("aiInsight-" + oI.severity);

                oContainer.addItem(oRow);
            });

            // ── Timestamp ───────────────────────────────────────────────
            if (oData.generatedAt) {
                var oTs = new Text({ text: "Analysis generated: " + oData.generatedAt });
                oTs.addStyleClass("aiTimestamp");
                oContainer.addItem(oTs);
            }
        },

        // ── Column Settings ────────────────────────────────────────────
        onColumnSettings: function () {
            if (!this._oColDialog) {
                this._buildColDialog();
            }
            this._syncCheckboxes();
            this._oColDialog.open();
        },

        _buildColDialog: function () {
            var oVBox = new VBox({ id: this.createId("colCbContainer") });

            _aColumnDefs.forEach(function (oDef, i) {
                oVBox.addItem(new CheckBox({
                    id:       this.createId("colCb_" + i),
                    text:     oDef.label,
                    selected: oDef.visible
                }));
            }.bind(this));

            this._oColDialog = new Dialog({
                title:        "Column Visibility",
                contentWidth: "360px",
                content: [
                    new ScrollContainer({
                        height:   "460px",
                        vertical: true,
                        content:  [oVBox]
                    })
                ],
                beginButton: new Button({
                    text:  "Apply",
                    type:  "Emphasized",
                    press: function () {
                        this._applyColumns();
                        this._oColDialog.close();
                    }.bind(this)
                }),
                endButton: new Button({
                    text:  "Cancel",
                    press: function () { this._oColDialog.close(); }.bind(this)
                })
            });

            this.getView().addDependent(this._oColDialog);
        },

        _syncCheckboxes: function () {
            var aCols = this.byId("vdicTable").getColumns();
            _aColumnDefs.forEach(function (oDef, i) {
                var oCb = this.byId("colCb_" + i);
                if (oCb && aCols[i]) oCb.setSelected(aCols[i].getVisible());
            }.bind(this));
        },

        _applyColumns: function () {
            var aCols = this.byId("vdicTable").getColumns();
            _aColumnDefs.forEach(function (oDef, i) {
                var oCb = this.byId("colCb_" + i);
                if (oCb && aCols[i]) aCols[i].setVisible(oCb.getSelected());
            }.bind(this));
            MessageToast.show("Column visibility updated.");
        }
    });
});