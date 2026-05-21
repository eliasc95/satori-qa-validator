export interface ExcelProperty {
  name: string;
  type: string;
  status: string; // '', 'parked', 'remove'
  description?: string; // Description column from Excel
}

export interface ExcelIdentityProperty {
  name: string;
  when: string;
  type: string;
  status: string;
  example?: string;
  description?: string;
}

export interface ExcelEvent {
  name: string;
  when: string;
  status: string;
  feature: string;
  action: string;
  notes: string;
  satoriValue: string;
  properties: ExcelProperty[];
}

export interface MasterJson {
  events: ExcelEvent[];
  identityProperties: ExcelIdentityProperty[];
  meta: { generatedAt: string; workbook: string };
}
