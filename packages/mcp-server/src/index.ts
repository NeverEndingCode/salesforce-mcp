#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  listOrgs,
  getOrgInfo,
  runSoql,
  describeSObject,
  listMetadata,
  getFieldDependencies,
  findFieldInReports,
} from '@sf-mcp/sf-core';

const server = new McpServer({
  name: 'sf-mcp-server',
  version: '0.1.0',
});

function asJsonContent(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}

function asErrorContent(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return { content: [{ type: 'text' as const, text: `Error: ${message}` }], isError: true };
}

server.tool(
  'list_orgs',
  'List all Salesforce orgs currently authorized via the local sf CLI (sf org list), including aliases and connection status.',
  {},
  async () => {
    try {
      return asJsonContent(await listOrgs());
    } catch (error) {
      return asErrorContent(error);
    }
  },
);

server.tool(
  'get_org_info',
  'Get details (username, org id, instance URL) for one authorized org by alias or username.',
  { targetOrg: z.string().describe('Org alias or username, as shown by list_orgs') },
  async ({ targetOrg }) => {
    try {
      return asJsonContent(await getOrgInfo(targetOrg));
    } catch (error) {
      return asErrorContent(error);
    }
  },
);

server.tool(
  'run_soql',
  'Run a live read-only SOQL query against an authorized org. Optionally use the Tooling API endpoint for tooling objects (e.g. MetadataComponentDependency).',
  {
    targetOrg: z.string().describe('Org alias or username, as shown by list_orgs'),
    soql: z.string().describe('SOQL query text'),
    useToolingApi: z.boolean().optional().describe('Run against the Tooling API instead of the standard Data API'),
  },
  async ({ targetOrg, soql, useToolingApi }) => {
    try {
      return asJsonContent(await runSoql(targetOrg, soql, { useToolingApi }));
    } catch (error) {
      return asErrorContent(error);
    }
  },
);

server.tool(
  'describe_sobject',
  'Describe an sObject\'s fields and relationships (schema) in an authorized org.',
  {
    targetOrg: z.string().describe('Org alias or username, as shown by list_orgs'),
    objectApiName: z.string().describe('API name of the object, e.g. "Account" or "My_Object__c"'),
  },
  async ({ targetOrg, objectApiName }) => {
    try {
      return asJsonContent(await describeSObject(targetOrg, objectApiName));
    } catch (error) {
      return asErrorContent(error);
    }
  },
);

server.tool(
  'list_metadata',
  'List metadata components of a given type in an authorized org (e.g. "Report", "Flow", "CustomObject").',
  {
    targetOrg: z.string().describe('Org alias or username, as shown by list_orgs'),
    metadataType: z.string().describe('Metadata type name, e.g. "Report", "Flow", "ApexClass"'),
  },
  async ({ targetOrg, metadataType }) => {
    try {
      return asJsonContent(await listMetadata(targetOrg, metadataType));
    } catch (error) {
      return asErrorContent(error);
    }
  },
);

server.tool(
  'get_field_dependencies',
  'Find what other metadata components (reports, flows, layouts, etc.) reference a given custom field (__c), via the Tooling API dependency graph. Only resolves custom fields, not standard fields. Note: this index can miss some report filter/column references — treat a zero-result response as "no known dependencies found", not a guarantee of zero usage.',
  {
    targetOrg: z.string().describe('Org alias or username, as shown by list_orgs'),
    objectApiName: z.string().describe('API name of the object the field belongs to, e.g. "Account"'),
    fieldApiName: z.string().describe('API name of the field, e.g. "My_Field__c"'),
  },
  async ({ targetOrg, objectApiName, fieldApiName }) => {
    try {
      return asJsonContent(await getFieldDependencies(targetOrg, objectApiName, fieldApiName));
    } catch (error) {
      return asErrorContent(error);
    }
  },
);

server.tool(
  'find_field_in_reports',
  'Find which reports actually reference a field (columns, filters, groupings) by scanning each report\'s Analytics REST describe payload directly. Slower than get_field_dependencies but more accurate for reports — the Tooling API dependency graph is known to miss many report column/filter references. Use this when get_field_dependencies returns no Report hits but you suspect the field is used in reports.',
  {
    targetOrg: z.string().describe('Org alias or username, as shown by list_orgs'),
    objectApiName: z.string().describe('API name of the object the field belongs to, e.g. "Account"'),
    fieldApiName: z.string().describe('API name of the field, e.g. "My_Field__c"'),
  },
  async ({ targetOrg, objectApiName, fieldApiName }) => {
    try {
      return asJsonContent(await findFieldInReports(targetOrg, objectApiName, fieldApiName));
    } catch (error) {
      return asErrorContent(error);
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
